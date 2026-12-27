import { it, expect } from 'vitest'
import { harness } from '../helpers.js'
import { db } from '../../backend/src/config/db.js'
import { tick, transition } from '../../backend/src/simulator/lifecycle.js'
const { api, user, request } = harness()
it('serializes cart changes and concurrent previews and checkout', async () => {
  const t = await user()
  await Promise.all(
    Array.from({ length: 4 }, () => api('/api/cart/items', t, { dish_id: 'D0001', quantity: 1 })),
  )
  const p = await api('/api/orders/preview', t, {})
  expect(p.total).toBe(1372)
  const q = await api('/api/orders/preview', t, {})
  const attempts = await Promise.all(
    [p, p, q, q].map((x) => api('/api/orders', t, { confirmation_id: x.confirmation_id })),
  )
  expect(attempts.filter((a) => a.status === 'PLACED')).toHaveLength(1)
  expect((await api('/api/orders', t)).orders).toHaveLength(1)
})
it('recovers overdue transitions without duplicates, streams history and remembers delivered orders', async () => {
  const t = await user()
  await api('/api/cart/items', t, { dish_id: 'D0001' })
  const { confirmation_id } = await api('/api/orders/preview', t, {})
  const { order_id: id } = await api('/api/orders', t, { confirmation_id })
  const snapshot = await db.order.update({ where: { id }, data: { nextTransitionAt: new Date(0) } })
  expect(await transition(snapshot, 'DELIVERED')).toBe(false)
  for (let i = 0; i < 4; i++) await Promise.all([tick(), tick()])
  const result = await api('/api/orders/' + id, t)
  expect(result.events.map((e: { status: string }) => e.status)).toEqual([
    'PLACED',
    'ACCEPTED',
    'PREPARING',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
  ])
  expect((await api('/api/orders/' + id + '/cancel', t, {})).code).toBe('CANCELLATION_NOT_ALLOWED')
  expect(
    (await (await request('/api/orders/' + id + '/events', t)).text()).match(/event: order.status.changed/g),
  ).toHaveLength(5)
  expect((await api('/api/preferences', t)).dishes[0].value).toBe('D0001')
  await api('/api/preferences', t, undefined, 'DELETE')
  expect((await api('/api/preferences', t)).dishes).toEqual([])
})
