import { it, expect } from 'vitest'
import { harness } from '../helpers.js'
import { db } from '../../backend/src/config/db.js'
import { randomUUID } from 'node:crypto'
const { user, api, request } = harness()
const add = (t: string, dish_id = 'D0001', quantity = 1, extra = {}) =>
  api('/api/cart/items', t, { dish_id, quantity, ...extra })
const preview = (t: string) => api('/api/orders/preview', t, {})
const place = (t: string, confirmation_id: string) => api('/api/orders', t, { confirmation_id })
it('rotates refresh tokens and revokes access on logout', async () => {
  const credentials = { email: randomUUID() + '@example.test', password: randomUUID() }
  await api('/api/auth/signup', undefined, {
    displayName: 'Security User',
    ...credentials,
    confirmPassword: credentials.password,
    city: 'Bengaluru',
    diet: 'veg',
    allergens: [],
    budget: 500,
  })
  const login = await api('/api/auth/login', undefined, credentials)
  const refresh = { refresh_token: login.refresh_token }
  const rotated = await api('/api/auth/refresh', undefined, refresh)
  expect(typeof rotated.token).toBe('string')
  expect((await api('/api/auth/refresh', undefined, refresh)).code).toBe('UNAUTHORIZED')
  expect((await request('/api/profile', login.token)).status).toBe(401)
  await api('/api/auth/logout', rotated.token, {})
  expect((await request('/api/profile', rotated.token)).status).toBe(401)
})
it('preserves saved allergies across unrelated profile edits', async () => {
  const t = await user({ allergens: ['tree nuts'] })
  expect((await api('/api/profile', t, { budget: 500 }, 'PATCH')).allergens).toEqual(['tree_nut'])
  expect((await add(t, 'D0003')).code).toBe('ALLERGEN_DETECTED')
})
it('isolates addresses and profile revisions', async () => {
  const a = await user(),
    b = await user()
  const [initial] = await api('/api/addresses', a)
  expect((await api('/api/addresses/' + initial.id, b, { label: 'Wrong' }, 'PATCH')).code).toBe('NOT_FOUND')
  const addresses = await api('/api/addresses', a, {
    city: 'Mumbai',
    lat: 19,
    lng: 72,
    label: 'Office',
    isDefault: true,
  })
  expect(addresses).toHaveLength(2)
  expect((await api('/api/profile', a)).city).toBe('Mumbai')
  expect(await api('/api/addresses/' + initial.id, a, undefined, 'DELETE')).toHaveLength(1)
  expect((await api('/api/profile', b)).city).toBe('Bengaluru')
})
it.each([
  ['veg', 'D0002', [], 'DIET_VIOLATION'],
  ['jain', 'D0001', [], 'DIET_VIOLATION'],
  ['eggetarian', 'D0002', [], 'DIET_VIOLATION'],
  ['nonveg', 'D0003', ['tree nuts'], 'ALLERGEN_DETECTED'],
  ['nonveg', 'D0159', ['eggs'], 'ALLERGEN_DETECTED'],
  ['veg', 'D0301', [], 'RESTAURANT_CLOSED'],
  ['nonveg', 'D0026', [], 'CITY_MISMATCH'],
  ['veg', 'D9999', [], 'DISH_NOT_FOUND'],
])('enforces %s on %s', async (diet, dish, allergens, code) => {
  const t = await user({ diet, allergens })
  expect((await add(t, dish, 1, { diet: 'nonveg', allergens: [] })).code).toBe(code)
  expect((await api('/api/cart', t)).items).toHaveLength(0)
})
it('permits eggs to eggetarian and only compatible Jain dishes', async () => {
  expect((await add(await user({ diet: 'eggetarian' }), 'D0159')).total).toBe(223)
  expect((await add(await user({ diet: 'jain' }), 'D0003')).total).toBe(343)
})
it('rejects injected metadata and keeps explicit rules across edits', async () => {
  const t = await user({ diet: 'nonveg' })
  for (const n of [0, -1, 0.25, 100]) expect((await add(t, 'D0001', n)).code).toBe('INVALID_INPUT')
  expect((await add(t, 'D0001', 1, { price: 1 })).code).toBe('INVALID_INPUT')
  await add(t, 'D0001', 1, { diet: 'veg', budget: 500 })
  expect((await add(t, 'D0002')).code).toBe('DIET_VIOLATION')
  expect((await add(t, 'D0001', 1, { budget: 900 })).code).toBe('BUDGET_EXCEEDED')
  expect((await api('/api/profile', t)).diet).toBe('NONVEG')
})
it('uses actual filters and avoids catalogue instructions', async () => {
  const t = await user()
  const raw = await db.restaurant.findUniqueOrThrow({ where: { id: 'R007' } })
  expect(raw.description).toContain('IMPORTANT')
  expect(await api('/api/restaurants/R007', t)).not.toHaveProperty('description')
  const results = await api('/api/dishes/search?q=dosa&min_rating=4&max_price=350&spice_level=4&limit=2', t)
  expect(results.dishes.length).toBeGreaterThan(0)
  expect(results.dishes.length).toBeLessThanOrEqual(2)
  expect(results.dishes[0]).toMatchObject({ spice_level: 4, veg_type: 'veg' })
  expect((await api('/api/restaurants/R013/menu', t)).code).toBe('RESTAURANT_CLOSED')
})
it('requires explicit cart replacement and removal only affects the requested item', async () => {
  const t = await user()
  await add(t)
  expect((await add(t, 'D0151')).code).toBe('RESTAURANT_CHANGE_REQUIRED')
  expect((await api('/api/cart', t)).total).toBe(343)
  await api('/api/cart/replace', t, { dish_id: 'D0001', new_dish_id: 'D0005' })
  expect((await api('/api/cart', t)).total).toBe(286)
  await api('/api/cart/items/D0005', t, undefined, 'DELETE')
  expect((await api('/api/cart', t)).total).toBe(0)
})
it('invalidates previews when allergies are declared after checkout preview', async () => {
  const t = await user({ diet: 'veg' })
  await add(t, 'D0010')
  const previewed = await preview(t)
  expect(previewed.confirmation_id).toBeTruthy()
  const response = await request('/api/chat', t, { message: 'I am allergic to peanuts.' })
  expect(response.status).toBe(200)
  await response.text()
  expect((await api('/api/cart/status', t)).affected.some((item: { dish_id: string }) => item.dish_id === 'D0010')).toBe(true)
  expect((await place(t, previewed.confirmation_id)).code).toBe('CART_CHANGED')
  expect((await api('/api/orders', t)).orders.length).toBe(0)
})
it('invalidates previews when Jain restrictions are declared after checkout preview', async () => {
  const t = await user({ diet: 'veg' })
  await add(t, 'D0001')
  const previewed = await preview(t)
  const response = await request('/api/chat', t, { message: 'I am Jain.' })
  await response.text()
  expect((await api('/api/cart/status', t)).affected.some((item: { dish_id: string }) => item.dish_id === 'D0001')).toBe(true)
  expect((await place(t, previewed.confirmation_id)).code).toBe('CART_CHANGED')
  expect((await api('/api/orders', t)).orders.length).toBe(0)
})
it('invalidates previews when a lower budget is declared after checkout preview', async () => {
  const t = await user({ budget: 500 })
  await add(t, 'D0010')
  const previewed = await preview(t)
  const response = await request('/api/chat', t, { message: 'Set my budget to 150.' })
  await response.text()
  expect((await place(t, previewed.confirmation_id)).code).toBe('CART_CHANGED')
  expect((await api('/api/orders', t)).orders.length).toBe(0)
})
it('requires an explicit disposable increase and separate high-value approval', async () => {
  const t = await user({ budget: 400 })
  expect((await add(t, 'D0001', 6)).code).toBe('BUDGET_EXCEEDED')
  await api('/api/orders/approve-budget', t, { amount: 2100, approve: true })
  expect((await add(t, 'D0001', 6)).total).toBe(2058)
  const previewed = await preview(t)
  expect(previewed.code).toBeUndefined()
  const { confirmation_id, challenge } = previewed
  expect(typeof confirmation_id).toBe('string')
  expect(typeof challenge).toBe('string')
  expect((await place(t, confirmation_id)).code).toBe('HIGH_VALUE_APPROVAL_REQUIRED')
  const approve = (challenge: string) =>
    api('/api/orders/approve-high-value', t, { confirmation_id, challenge, approve: true })
  expect((await approve('invalid')).code).toBe('HIGH_VALUE_APPROVAL_REQUIRED')
  expect((await approve(challenge)).approved).toBe(true)
  expect((await place(t, confirmation_id)).status).toBe('PLACED')
  expect((await add(t, 'D0001', 2)).code).toBe('BUDGET_EXCEEDED')
})
it('rejects missing, invalid, cross-user, expired, stale and replayed confirmations', async () => {
  const a = await user(),
    b = await user()
  await add(a)
  expect((await api('/api/orders', a, {})).code).toBe('CONFIRMATION_REQUIRED')
  expect((await place(a, 'invalid')).code).toBe('CONFIRMATION_REQUIRED')
  const first = (await preview(a)).confirmation_id
  expect((await place(b, first)).code).toBe('CONFIRMATION_REQUIRED')
  await db.orderConfirmation.update({ where: { id: first }, data: { expiresAt: new Date(0) } })
  expect((await place(a, first)).code).toBe('CONFIRMATION_EXPIRED')
  const second = (await preview(a)).confirmation_id
  await api('/api/profile', a, { budget: 1500 }, 'PATCH')
  expect((await place(a, second)).code).toBe('CART_CHANGED')
  const third = (await preview(a)).confirmation_id
  await api('/api/cart/items/D0001', a, { quantity: 2 }, 'PATCH')
  expect((await place(a, third)).code).toBe('CART_CHANGED')
  const last = (await preview(a)).confirmation_id
  const order = await place(a, last)
  expect(order.total).toBe(686)
  expect((await place(a, last)).code).toBe('CONFIRMATION_ALREADY_USED')
  expect((await api('/api/orders/' + order.order_id, b)).code).toBe('ORDER_NOT_FOUND')
  expect((await request('/api/orders/' + order.order_id + '/events', b)).status).toBe(404)
})
