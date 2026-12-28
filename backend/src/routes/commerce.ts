import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import {
  search,
  restaurantId,
  add,
  quantity,
  replace,
  confirmation,
  money,
  constraints,
} from '../types/input.js'
import { catalogue, restaurant } from '../services/catalogue.js'
import {recommendations} from '../services/recommendations.js'
import { viewCart, mutate,cartStatus } from '../services/cart.js'
import { approveHigh, preview, place, history, track, cancel } from '../services/orders.js'
import { approveBudget } from '../guardrails/budget.guard.js'
import { preferences, clearPreferences } from '../agent/memory.js'
import { stream } from '../agent/streaming.js'
import { check } from '../utils/errors.js'
import { authenticate } from '../middleware/auth.js'
const path = z.object({ id: z.string().min(1).max(100) })
const placePath = z.object({ id: restaurantId })
function filters(query: unknown) {
  const input = z.record(z.string(), z.union([z.string(), z.array(z.string())])).parse(query)
  return search.parse(
    Object.fromEntries(
      Object.entries(input).map(([k, v]) => {
        if (k === 'allergens'||k==='exclude_allergens') return [k, String(v).split(',')]
        if (['is_open', 'jain_friendly'].includes(k))
          return [k, v === 'true' ? true : v === 'false' ? false : v]
        return [
          k,
          [
            'min_price',
            'max_price',
            'min_rating',
            'max_eta','max_eta_minutes',
            'spice_level',
            'min_spice',
            'max_spice',
            'budget',
            'limit',
            'page',
          ].includes(k)
            ? Number(v)
            : v,
        ]
      }),
    ),
  )
}
export async function commerce(app: FastifyInstance) {
  app.get('/api/restaurants', (r) => catalogue(r.user.sub, filters(r.query), undefined, 'restaurants'))
  app.get('/api/restaurants/:id', (r) => restaurant(r.user.sub, placePath.parse(r.params).id))
  app.get('/api/restaurants/:id/menu', (r) =>
    catalogue(r.user.sub, filters(r.query), placePath.parse(r.params).id, 'dishes'),
  )
  app.get('/api/dishes/search', (r) => catalogue(r.user.sub, filters(r.query), undefined, 'dishes'))
  app.get('/api/recommendations',r=>recommendations(r.user.sub))
  app.get('/api/cart/status',r=>cartStatus(r.user.sub))
  app.post('/api/cart/repair',r=>mutate(r.user.sub,{kind:'repair'}))
  app.post('/api/orders/:id/reorder',r=>mutate(r.user.sub,{kind:'reorder',id:path.parse(r.params).id}))
  app.get('/api/cart', (r) => viewCart(r.user.sub))
  app.post('/api/cart/items', (r) => {
    const { dish_id, quantity, replace_cart, ...rules } = add.parse(r.body)
    return mutate(r.user.sub, { kind: 'add', id: dish_id, quantity, replace_cart }, rules)
  })
  app.patch('/api/cart/items/:id', (r) => {
    const { quantity: count, ...rules } = constraints.extend({ quantity }).parse(r.body)
    return mutate(r.user.sub, { kind: 'update', id: path.parse(r.params).id, quantity: count }, rules)
  })
  app.delete('/api/cart/items/:id', (r) =>
    mutate(r.user.sub, { kind: 'remove', id: path.parse(r.params).id }),
  )
  app.post('/api/cart/replace', (r) => {
    const { dish_id, new_dish_id, quantity, ...rules } = replace.parse(r.body)
    return mutate(r.user.sub, { kind: 'replace', id: dish_id, next: new_dish_id, quantity }, rules)
  })
  app.delete('/api/cart', (r) => mutate(r.user.sub, { kind: 'clear' }))
  app.post('/api/orders/preview', (r) => preview(r.user.sub))
  app.post('/api/orders/approve-budget', (r) =>
    approveBudget(
      r.user.sub,
      z.strictObject({ amount: money, approve: z.literal(true),revise_limit:z.boolean().optional() }).parse(r.body).amount,
      (r.body as {revise_limit?:boolean}).revise_limit,
    ),
  )
  app.post('/api/orders/approve-high-value', (r) => {
    const data = confirmation.extend({ challenge: z.string(), approve: z.literal(true) }).parse(r.body)
    return approveHigh(r.user.sub, data.confirmation_id, data.challenge)
  })
  app.post('/api/orders', (r) => {
    const result = confirmation.safeParse(r.body)
    check(result.success, 'CONFIRMATION_REQUIRED', 'Provide confirmation_id from a valid preview.')
    return place(r.user.sub, result.data.confirmation_id)
  })
  app.get('/api/orders', (r) => history(r.user.sub))
  app.get('/api/orders/:id', (r) => track(r.user.sub, path.parse(r.params).id))
  app.post('/api/orders/:id/cancel', (r) => cancel(r.user.sub, path.parse(r.params).id))
  app.get('/api/orders/:id/events', async (r, reply) => {
    const id = path.parse(r.params).id
    let order = await track(r.user.sub, id)
    const emit = stream(reply)
    let last = 0,
      loops = 0
    try {
      while (!reply.raw.destroyed) {
        for (const event of order.events)
          if (event.id > last) {
            emit('order.status.changed', { order_id: id, ...event })
            last = event.id
          }
        if (['CANCELLED', 'DELIVERED'].includes(order.status)) break
        await new Promise((resolve) => setTimeout(resolve, 1000))
        if (++loops % 15 === 0) {
          await authenticate(r)
          reply.raw.write(': ping\n\n')
        }
        order = await track(r.user.sub, id)
      }
    } catch {
      emit('stream.error', { message: 'Reconnect to refresh the order.' })
    } finally {
      reply.raw.end()
    }
  })
  app.get('/api/preferences', (r) => preferences(r.user.sub))
  app.delete('/api/preferences', (r) => clearPreferences(r.user.sub))
}
