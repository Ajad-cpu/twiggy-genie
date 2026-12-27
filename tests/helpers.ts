import { beforeAll, afterAll, expect } from 'vitest'
import { buildApp } from '../backend/src/app.js'
import { db } from '../backend/src/config/db.js'
import { env } from '../backend/src/config/env.js'
export function harness() {
  let app: Awaited<ReturnType<typeof buildApp>>
  let base = ''
  beforeAll(async () => {
    if (env.NODE_ENV === 'production') throw new Error('Use a development or test database.')
    app = await buildApp({ simulate: false })
    base = await app.listen({ port: 0, host: '127.0.0.1' })
    env.MCP_BASE_URL = base + '/mcp'
  })
  afterAll(async () => {
    await app?.close()
    await db.$disconnect()
  })
  async function request(
    path: string,
    token?: string,
    body?: unknown,
    method = body === undefined ? 'GET' : 'POST',
  ) {
    return fetch(base + path, {
      method,
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: JSON.stringify(body),
    })
  }
  async function api(path: string, token?: string, body?: unknown, method?: string) {
    const response = await request(path, token, body, method)
    return response.json()
  }
  async function user(profile: Record<string, unknown> = {}): Promise<string> {
    const result = await api('/api/eval/token', undefined, {
      city: 'Bengaluru',
      diet: 'veg',
      allergens: [],
      ...profile,
    })
    expect(typeof result.token).toBe('string')
    return result.token
  }
  return { request, api, user, url: () => base }
}
