import { it, expect } from 'vitest'
import { harness } from '../helpers.js'
import { db } from '../../backend/src/config/db.js'
import { env } from '../../backend/src/config/env.js'
import { parseLocal } from '../../backend/src/agent/intent-parser.js'
const { api, user, request } = harness()
env.NVIDIA_API_KEY = undefined

it('isolates signup, manual login and credential issuance', async () => {
  const email = 'user-' + crypto.randomUUID() + '@example.test'
  const password = 'Str0ngP@ssw0rd!'
  const created = await api('/api/auth/signup', undefined, {
    displayName: 'Test User',
    email,
    password,
    confirmPassword: password,
    city: 'Bengaluru',
    diet: 'veg',
    allergens: [],
    budget: 500,
  })
  expect(created.message).toContain('Please sign in to continue')
  const logged = await api('/api/auth/login', undefined, { email, password })
  expect(typeof logged.token).toBe('string')
  const a = logged.token
  const b = await user()
  expect((await api('/api/cart', a)).total).toBe(0)
  expect((await api('/api/cart', b)).total).toBe(0)
  expect((await api('/api/integrations', a)).canIssue).toBe(true)
  expect((await api('/api/integrations', b)).canIssue).toBe(false)
})
it('keeps a custom default, clears budget, repairs profile conflicts and validates coordinates', async () => {
  const t = await user({ budget: 400 })
  const address = { city: 'Bengaluru', lat: 12, lng: 77, label: 'Office', isDefault: true }
  expect((await api('/api/addresses', t, { ...address, lat: -91 })).code).toBe('INVALID_INPUT')
  expect((await api('/api/addresses', t, { ...address, address: 'unsupported' })).code).toBe('INVALID_INPUT')
  await api('/api/addresses', t, address)
  await api('/api/cart/items', t, { dish_id: 'D0010' })
  const p = await api(
    '/api/profile',
    t,
    {
      city: 'Bengaluru',
      budget: null,
      displayName: 'Tester',
      allergens: ['peanut'],
      preferredSpice: 0,
      preferredCuisine: 'Healthy',
    },
    'PATCH',
  )
  expect(p).toMatchObject({ address, budget: null, displayName: 'Tester', preferredSpice: 0 })
  expect(await api('/api/addresses', t)).toHaveLength(2)
  expect((await api('/api/cart/status', t)).affected[0].dish_id).toBe('D0010')
  expect((await api('/api/cart/repair', t, {})).items).toHaveLength(0)
  expect((await api('/api/addresses/' + p.address.id, t, undefined, 'DELETE')).code).toBe('DEFAULT_ADDRESS')
})
it.each([
  ['peanut', 'मूंगफली', 'D0010', 'Bengaluru'],
  ['tree_nut', 'ट्री नट्स', 'D0003', 'Bengaluru'],
  ['dairy', 'दूध', 'D0053', 'Delhi'],
  ['soy', 'सोया', 'D0051', 'Delhi'],
  ['gluten', 'ग्लूटेन', 'D0003', 'Bengaluru'],
  ['shellfish', 'शेलफिश', 'D0353', 'Delhi'],
  ['egg', 'अंडे', 'D0056', 'Delhi'],
])('enforces %s in Hindi through chat and REST', async (tag, hindi, dish_id, city) => {
  const t = await user({ city, diet: 'nonveg' })
  const text = 'मुझे ' + hindi + ' से एलर्जी है'
  expect(parseLocal(text).rules.allergens).toContain(tag)
  const reply = await (await request('/api/chat', t, { message: text })).text()
  expect(reply.includes('constrain_cart')).toBe(true)
  expect((await api('/api/cart/items', t, { dish_id })).code).toBe('ALLERGEN_DETECTED')
})
it('uses contextual yes, emits the committed version and handles Hinglish follow-ups', async () => {
  const t = await user()
  let conversation_id: string | undefined
  async function send(message: string) {
    const reply = await (await request('/api/chat', t, { message, conversation_id })).text()
    const events = reply
      .trim()
      .split('\n\n')
      .filter((e) => e.startsWith('event: '))
      .map((e) => ({ name: e.split('\n')[0].slice(7), data: JSON.parse(e.split('\n')[1].slice(6)) }))
    conversation_id = events[0].data.conversation_id
    return events
  }
  expect((await send('yes')).some((e) => e.name === 'order.placed')).toBe(false)
  await send('300 rupaye ke andar spicy khana order karo.')
  const spicy = await api('/api/cart', t)
  expect(spicy.items[0].spice_level).toBeGreaterThanOrEqual(3)
  expect(spicy.total).toBeLessThanOrEqual(300)
  await send('clear my cart')
  await send('Mujhe Jain khana chahiye.')
  await send('Peanut se allergy hai.')
  const rec = (await send('Kam spicy wala dikhao.')).find((e) => e.name === 'recommendations')!.data.dishes
  expect(rec.length).toBeGreaterThan(0)
  for (const d of rec) {
    expect(d.jain_friendly).toBe(true)
    expect(d.spice_level).toBeLessThanOrEqual(2)
    expect(d.allergens).not.toContain('peanut')
  }
  await send('add D0005')
  await send('Do plate kar do.')
  const before = await api('/api/cart', t)
  expect(before.items[0].quantity).toBe(2)
  const after = (await send('yes')).find((e) => e.name === 'cart.updated')!.data
  expect(after.cart_version).toBeGreaterThan(before.cart_version)
  expect(after).toEqual(await api('/api/cart', t))
  expect(after.items).toHaveLength(0)
  expect((await send('Mera order kahan hai?')).some((e) => e.data.tool === 'track_order')).toBe(true)
  expect((await send('Mera latest order cancel karo.')).some((e) => e.data.status === 'CANCELLED')).toBe(true)
  const other = await user()
  expect((await request('/api/conversations/' + conversation_id, other)).status).toBe(404)
  const history = await api('/api/conversations/' + conversation_id, t)
  expect(JSON.stringify(history).includes('confirmation_id')).toBe(false)
})
it('validates group invitation rotation, scope, participant profiles, versions and isolated checkout', async () => {
  const host = await user(),
    guest = await user({ allergens: ['peanut'], city: 'Delhi' }),
    outsider = await user()
  await api('/api/cart/items', host, { dish_id: 'D0001' })
  const g = await api('/api/groups', host, {})
  const path = '/api/groups/' + g.id
  const join = (invitation: string) => api('/api/groups/join', guest, { invitation })
  expect((await request(path, outsider)).status).toBe(404)
  const next = await api(path + '/invite', host, {})
  expect((await join(g.invitation)).code).toBe('INVALID_INVITE')
  expect((await join(next.invitation)).id).toBe(g.id)
  for (const operation of ['invite', 'close', 'preview'])
    expect((await api(path + '/' + operation, guest, {})).code).toBe('HOST_ONLY')
  const menu = await api(path + '/menu?shared=true&page=1', guest)
  expect(menu.city).toBe('Bengaluru')
  expect((await api(path + '/items', host, { dish_id: 'D0010', shared: true, quantity: 1 })).code).toBe(
    'ALLERGEN_DETECTED',
  )
  expect((await api(path + '/items', guest, { dish_id: 'D0005', shared: true, quantity: 1 })).updated).toBe(
    true,
  )
  const group = await api(path, guest)
  const line = path + '/items/' + group.members.find((m: { me: boolean }) => m.me).items[0].id
  expect((await api(line, host, undefined, 'DELETE')).code).toBe('NOT_FOUND')
  const preview = () => api(path + '/preview', host, {})
  const place = (confirmation_id: string) => api('/api/orders', host, { confirmation_id })
  const first = await preview()
  await api(line, guest, { quantity: 2 }, 'PATCH')
  expect((await place(first.confirmation_id)).code).toBe('CART_CHANGED')
  const second = await preview()
  await api('/api/profile', guest, { preferredSpice: 3 }, 'PATCH')
  expect((await place(second.confirmation_id)).code).toBe('CART_CHANGED')
  const final = await preview()
  expect((await place(final.confirmation_id)).total).toBe(572)
  expect((await api(path, guest)).closed).toBe(true)
  expect((await api('/api/cart', host)).total).toBe(343)
  expect((await api('/api/cart', guest)).total).toBe(0)
  const another = await api('/api/groups', host, {})
  await db.groupOrder.update({ where: { id: another.id }, data: { expiresAt: new Date(0) } })
  expect((await join(another.invitation)).code).toBe('EXPIRED_INVITE')
  expect((await api('/api/groups/' + another.id + '/close', host, {})).closed).toBe(true)
})
it('publishes only measured, sanitized evaluation fields', async () => {
  const report = await api('/api/evaluation', await user())
  expect(report.cases).toHaveLength(40)
  expect(report.summary.success).toBe(report.cases.filter((c: { success: boolean }) => c.success).length)
  expect(
    /"(?:cart|placed|answer|confirmation_id|challenge|token|profile)":/.test(JSON.stringify(report)),
  ).toBe(false)
})
