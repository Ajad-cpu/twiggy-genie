import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const api = (process.env.DEPLOYED_API_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '')
const frontend = (process.env.DEPLOYED_FRONTEND_URL ?? '').replace(/\/+$/, '')
const mandatory = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
]
const checks = []
const pass = (name, detail = '') => checks.push({ name, ok: true, detail })
const fail = (name, error) => checks.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) })

async function jsonFetch(path, options = {}) {
  const response = await fetch(api + path, options)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`${response.status} ${body.code ?? ''} ${body.message ?? ''}`.trim())
  return body
}

let token
let secondToken
let client
try {
  const health = await jsonFetch('/health')
  if (health.ok) pass('backend availability')
  else fail('backend availability', 'health response was not ok')
} catch (error) { fail('backend availability', error) }

try {
  const ready = await jsonFetch('/ready')
  if (ready.ready && ready.catalogue?.restaurants > 0 && ready.catalogue?.dishes > 0)
    pass('database and catalogue readiness', `${ready.catalogue.restaurants} restaurants, ${ready.catalogue.dishes} dishes`)
  else fail('database and catalogue readiness', 'catalogue is missing')
} catch (error) { fail('database and catalogue readiness', error) }

try {
  const result = await jsonFetch('/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 }),
  })
  token = result.token
  if (typeof token === 'string') pass('evaluation token generation')
  else fail('evaluation token generation', 'token missing')
} catch (error) { fail('evaluation token generation', error) }

try {
  const result = await jsonFetch('/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ diet: 'nonveg', allergens: [], city: 'Mumbai', budget: 500 }),
  })
  secondToken = result.token
  pass('fresh isolated evaluation account')
} catch (error) { fail('fresh isolated evaluation account', error) }

try {
  if (!token) throw new Error('evaluation token unavailable')
  client = new Client({ name: 'twiggy-deployment-smoke', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(api + '/mcp'), {
    requestInit: { headers: { authorization: 'Bearer ' + token } },
  }))
  const listed = await client.listTools()
  const names = listed.tools.map((tool) => tool.name)
  const missing = mandatory.filter((name) => !names.includes(name))
  if (missing.length) fail('MCP tool discovery', 'missing ' + missing.join(', '))
  else pass('MCP tool discovery', names.length + ' tools')

  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args })
    if (result.isError) throw new Error(String(result.structuredContent?.code ?? 'MCP tool failed'))
    return result.structuredContent
  }
  const found = await call('search_restaurants', { dish_name: 'dosa', limit: 5 })
  if (found.dishes?.length) pass('restaurant search')
  else fail('restaurant search', 'no dishes returned')

  const menu = await call('get_menu', { restaurant_id: 'R001', dish_name: 'dosa', limit: 5 })
  if (menu.dishes?.length) pass('menu retrieval')
  else fail('menu retrieval', 'no menu items returned')

  const cart = await call('add_to_cart', { dish_id: 'D0001', quantity: 1 })
  if (typeof cart.cart_version === 'number') pass('cart operations')
  else fail('cart operations', 'cart version missing')
  await call('view_cart')
  pass('view cart')

  const preview = await call('preview_order')
  if (preview.confirmation_id) pass('order preview')
  else fail('order preview', 'confirmation id missing')

  const placed = await call('place_order', { confirmation_id: preview.confirmation_id })
  if (placed.order_id) pass('order placement')
  else fail('order placement', 'order id missing')

  const tracked = await call('track_order', { order_id: placed.order_id })
  if (tracked.order_id) pass('order tracking')
  else fail('order tracking', 'tracking response missing order id')

  const cancelled = await call('cancel_order', { order_id: placed.order_id })
  if (cancelled.status === 'CANCELLED') pass('order cancellation')
  else fail('order cancellation', 'order was not cancelled')

  const invalid = await client.callTool({ name: 'place_order', arguments: { confirmation_id: 'invalid' } })
  if (invalid.isError) pass('invalid confirmation rejection')
  else fail('invalid confirmation rejection', 'invalid confirmation was accepted')

  if (secondToken) {
    const second = new Client({ name: 'twiggy-deployment-cross-user', version: '1.0.0' })
    await second.connect(new StreamableHTTPClientTransport(new URL(api + '/mcp'), {
      requestInit: { headers: { authorization: 'Bearer ' + secondToken } },
    }))
    const cross = await second.callTool({ name: 'place_order', arguments: { confirmation_id: preview.confirmation_id } })
    if (cross.isError) pass('cross-user isolation')
    else fail('cross-user isolation', 'another user accepted confirmation')
    await second.close()
  }
} catch (error) { fail('MCP and cart smoke', error) }
finally {
  await client?.close().catch(() => undefined)
}

try {
  if (frontend) {
    const response = await fetch(frontend)
    if (response.ok) pass('frontend availability')
    else fail('frontend availability', `HTTP ${response.status}`)
  } else {
    pass('frontend availability', 'DEPLOYED_FRONTEND_URL not set; check omitted')
  }
} catch (error) { fail('frontend availability', error) }

for (const check of checks) console.log(`${check.ok ? 'PASS' : 'FAIL'} ${check.name}${check.detail ? ' - ' + check.detail : ''}`)
const failures = checks.filter((check) => !check.ok)
process.exitCode = failures.length ? 1 : 0
