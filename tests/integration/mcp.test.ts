import { test, expect } from 'vitest'
import { connect } from '../../backend/src/mcp/client.js'
import { harness } from '../helpers.js'
const { user, url, request, api } = harness()
test('refuses unauthenticated MCP requests', async () => {
  expect((await request('/mcp', undefined, {})).status).toBe(401)
})
test('allows configured development origins and rejects unrelated origins', async () => {
  const allowed = await fetch(url() + '/api/config', {
    method: 'OPTIONS',
    headers: {
      origin: 'http://localhost:5173',
      'access-control-request-method': 'POST',
    },
  })
  expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')

  const rejected = await fetch(url() + '/api/config', {
    method: 'OPTIONS',
    headers: {
      origin: 'https://evil.example',
      'access-control-request-method': 'POST',
    },
  })
  expect(rejected.headers.get('access-control-allow-origin')).toBeNull()
})
test('official Streamable HTTP client initializes, lists schemas and calls the eight mandatory tools', async () => {
  const token = await user({ allergens: ['peanut'], budget: 500 })
  const client = await connect(url() + '/mcp', 'Bearer ' + token)
  try {
    const { tools } = await client.listTools()
    expect(tools.length).toBeGreaterThanOrEqual(16)
    expect(tools.every((t) => t.inputSchema && t.outputSchema)).toBe(true)
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = await client.callTool({ name, arguments: args })
      expect(
        result.isError,
        JSON.stringify((result.structuredContent as { code?: string })?.code),
      ).toBeFalsy()
      return result.structuredContent as Record<string, unknown>
    }
    expect((await call('search_restaurants', { dish_name: 'dosa' })).total_dishes).toBeGreaterThan(0)
    expect((await call('get_menu', { restaurant_id: 'R001' })).dishes).toContainEqual(
      expect.objectContaining({ dish_id: 'D0001' }),
    )
    expect((await call('add_to_cart', { dish_id: 'D0001', quantity: 1 })).total).toBe(343)
    expect((await call('view_cart')).total).toBe(343)
    const missing = await client.callTool({ name: 'place_order', arguments: {} })
    expect((missing.structuredContent as { code: string }).code).toBe('CONFIRMATION_REQUIRED')
    const { confirmation_id } = await call('preview_order')
    const { order_id } = await call('place_order', { confirmation_id })
    expect((await call('track_order', { order_id })).status).toBe('PLACED')
    expect((await call('cancel_order', { order_id })).status).toBe('CANCELLED')
  } finally {
    await client.close()
  }
})
test('scopes and revokes personal credentials with the official SDK', async () => {
  const { randomUUID } = await import('node:crypto')
  const email = randomUUID() + '@example.test'
  const password = randomUUID()
  await api('/api/auth/signup', undefined, {
    displayName: 'Credential User',
    email,
    password,
    confirmPassword: password,
    city: 'Bengaluru',
    diet: 'veg',
    allergens: [],
    budget: 500,
  })
  const login = await api('/api/auth/login', undefined, { email, password })
  const token = login.token
  for (const scope of ['read', 'order']) {
    const key = await (await request('/api/integrations', token, { scope, label: scope })).json()
    expect(typeof key.token).toBe('string')
    const client = await connect(url() + '/mcp', 'Bearer ' + key.token)
    try {
      const { tools } = await client.listTools()
      expect(tools.some((t) => t.name === 'place_order')).toBe(scope === 'order')
      const result = await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001' } })
      if (scope === 'read') expect((result.structuredContent as { code: string }).code).toBe('SCOPE_DENIED')
      else expect(result.isError).toBeFalsy()
      expect((await request('/api/profile', key.token)).status).toBe(401)
      const info = await (await request('/api/integrations', token)).json()
      expect(JSON.stringify(info).includes(key.token)).toBe(false)
      expect((await request('/api/integrations/' + info.keys[0].id, token, undefined, 'DELETE')).ok).toBe(
        true,
      )
      expect((await request('/mcp', key.token, {})).status).toBe(401)
    } finally {
      await client.close()
    }
  }
})
