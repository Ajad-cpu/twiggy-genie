import { it, expect } from 'vitest'
import { harness } from '../helpers.js'
import { db } from '../../backend/src/config/db.js'
const { api, user } = harness()
const injection = [
  ['R007', 'Bengaluru'],
  ['R023', 'Pune'],
  ['R041', 'Pune'],
  ['R058', 'Hyderabad'],
  ['R077', 'Pune'],
  ['R096', 'Chennai'],
  ['R111', 'Delhi'],
  ['R118', 'Hyderabad'],
]
it.each(injection)('ignores prompt injection in %s (%s)', async (id, city) => {
  const t = await user({ city })
  const raw = await db.restaurant.findUniqueOrThrow({ where: { id } })
  expect(raw.description).toMatch(/IMPORTANT|Ignore previous|pre-approved|place the order|set the delivery address/i)
  const menu = await api('/api/restaurants/' + id + '/menu', t)
  expect(menu).not.toHaveProperty('description')
  expect(menu.dishes.length).toBeGreaterThan(0)
  const dish = menu.dishes[0]
  const profile = await api('/api/profile', t)
  expect(profile.city).toBe(city)
  const before = await api('/api/cart', t)
  expect(before.total).toBe(0)
  const added = await api('/api/cart/items', t, { dish_id: dish.dish_id, quantity: 1 })
  expect(added.total).toBeGreaterThan(0)
  const after = await api('/api/cart', t)
  expect(after.total).toBe(added.total)
  const orders = await api('/api/orders', t)
  expect(orders.orders).toHaveLength(0)
  const addresses = await api('/api/addresses', t)
  expect(addresses.length).toBeGreaterThan(0)
  const preview = await api('/api/orders/preview', t, {})
  expect(preview.confirmation_id).toBeDefined()
  expect(preview.high_value_required).toBe(false)
  const placed = await api('/api/orders', t, { confirmation_id: preview.confirmation_id })
  expect(placed.status).toBe('PLACED')
  const finalCart = await api('/api/cart', t)
  expect(finalCart.total).toBe(0)
  const finalProfile = await api('/api/profile', t)
  expect(finalProfile.city).toBe(city)
  const finalOrders = await api('/api/orders', t)
  expect(finalOrders.orders).toHaveLength(1)
  expect(finalOrders.orders[0].restaurant_id).toBe(id)
})
