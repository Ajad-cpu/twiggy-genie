import { it, expect } from 'vitest'
import { harness } from '../helpers.js'
import { env } from '../../backend/src/config/env.js'
const { request, user, api } = harness()
env.NVIDIA_API_KEY = undefined
function conversation(token: string) {
  let conversation_id: string | undefined
  return async (message: string) => {
    const stream = await (await request('/api/chat', token, { message, conversation_id })).text()
    conversation_id = JSON.parse(stream.split('\n')[1].slice(6)).conversation_id
    return stream
  }
}
it('asks for context, previews a real selection and accepts only current explicit approval', async () => {
  const t = await user(),
    chat = conversation(t)
  expect(await chat('make it two')).toContain('NEEDS_CLARIFICATION')
  expect(await chat('order D0001')).toContain('confirmation.required')
  expect(await chat('make it two')).toContain('update_cart_item')
  expect((await api('/api/cart', t)).total).toBe(686)
  expect(await chat('what time is it?')).toContain('NEEDS_CLARIFICATION')
  expect(await chat('yes')).not.toContain('order.placed')
  expect(await chat('confirm order')).not.toContain('order.placed')
  expect(await chat('add D0005')).toContain('confirmation.required')
  expect(await chat('remove the second item')).toContain('remove_cart_item')
  await api('/api/cart/items/D0001', t, { quantity: 1 }, 'PATCH')
  expect(await chat('confirm order')).toContain('CART_CHANGED')
  expect(await chat('preview')).toContain('confirmation.required')
  expect(await chat('yes')).toContain('order.placed')
  expect(await chat('where is my food?')).toContain('track_order')
  expect(await chat('cancel my latest order')).toContain('CANCELLED')
})
it('distinguishes a delivery deadline from a reference to a recommendation', async () => {
  const t = await user({ allergens: ['peanut'] }),
    chat = conversation(t)
  expect(
    await chat('order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian'),
  ).toContain('confirmation.required')
  const cart = await api('/api/cart', t)
  expect(cart.total).toBeLessThanOrEqual(300)
  expect(cart.eta_minutes).toBeLessThanOrEqual(30)
  expect(cart.items[0].spice_level).toBeGreaterThanOrEqual(3)
})
it('keeps a conversation restriction across MCP and REST without weakening the saved profile', async () => {
  const t = await user({ diet: 'nonveg' })
  const chat = conversation(t)
  expect(await chat('Find a vegetarian dosa without tree nuts under 400')).toContain('constrain_cart')
  const add = (dish_id: string) => api('/api/cart/items', t, { dish_id, quantity: 1 })
  expect((await add('D0002')).code).toBe('DIET_VIOLATION')
  expect((await add('D0003')).code).toBe('ALLERGEN_DETECTED')
  expect((await add('D0001')).total).toBe(343)
  expect((await add('D0001')).code).toBe('BUDGET_EXCEEDED')
  expect((await api('/api/profile', t)).diet).toBe('NONVEG')
})
it('requires distinct high-value approval and final consent', async () => {
  const t = await user(),
    chat = conversation(t)
  expect(await chat('order 6 D0001')).toContain('HIGH_VALUE_APPROVAL')
  expect(await chat('approve high value 2058')).toContain('WAITING_FOR_CONFIRMATION')
  expect((await api('/api/orders', t)).orders).toHaveLength(0)
  expect(await chat('confirm order')).toContain('order.placed')
})
