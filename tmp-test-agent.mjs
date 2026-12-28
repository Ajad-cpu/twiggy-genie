import { buildApp } from './backend/src/app.js'
import { env } from './backend/src/config/env.js'
const app = await buildApp({ simulate: false })
const base = await app.listen({ host: '127.0.0.1', port: 0 })
env.MCP_BASE_URL = base + '/mcp'
async function tokenFor(p) {
  const r = await fetch(base + '/api/eval/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) })
  return (await r.json()).token
}
async function chat(t, m, c) {
  const rr = await fetch(base + '/api/chat', { headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' }, method: 'POST', body: JSON.stringify({ message: m, conversation_id: c }) })
  const txt = await rr.text()
  const chunks = txt.split('\n\n').filter((x) => x.startsWith('event: ')).map((x) => ({ name: x.split('\n')[0].slice(7), data: JSON.parse(x.split('\n')[1].slice(6)) }))
  const conv = chunks.find((e) => e.name === 'conversation')
  return { chunks, conversation_id: conv ? conv.data.conversation_id : c, text: txt }
}
async function inspect(t, p) {
  const r = await fetch(base + p, { headers: { authorization: 'Bearer ' + t } })
  return r.json()
}
const t = await tokenFor({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 })
let cid
for (const m of ['Order a croissant under ₹500']) {
  const r = await chat(t, m, cid)
  cid = r.conversation_id
  console.log('MSG:', m)
  console.log('TEXT:', r.chunks.filter((e) => e.name === 'message.delta').map((e) => e.data.text).join(''))
  const cart = await inspect(t, '/api/cart')
  console.log('CART items:', cart.items.map((i) => i.dish_id + ':' + i.quantity), 'total:', cart.total)
}
await app.close()
