import { describe, it, expect } from 'vitest'
import { harness } from '../helpers.js'
import { env } from '../../backend/src/config/env.js'
const { request, api, user } = harness()
env.NVIDIA_API_KEY = undefined
function conversation(token: string) {
  let conversation_id: string | undefined
  return async (message: string) => {
    const stream = await (await request('/api/chat', token, { message, conversation_id })).text()
    const events = [...stream.matchAll(/^event: (.+)\ndata: (.+)$/gm)].map((m) => ({ event: m[1], data: JSON.parse(m[2]) }))
    conversation_id = events.find((e) => e.event === 'conversation')?.data.conversation_id
    return {
      text: events.filter((e) => e.event === 'message.delta').map((e) => e.data.text).join(''),
      events,
      stream,
    }
  }
}
const cart = async (token: string) => api('/api/cart', token)
describe('AI ordering regressions', () => {
  it('does not substitute an unrelated dish for an unknown food request', async () => {
    const t = await user(),
      chat = conversation(t)
    const before = await cart(t)
    expect(before.total).toBe(0)
    const r1 = await chat('Order a falafel wrap under ₹500')
    expect(r1.events.some((e) => e.event === 'confirmation.required')).toBe(false)
    expect((await cart(t)).total).toBe(0)
    if (!r1.text) console.log('DEBUG STREAM', r1.stream)
    expect(r1.text).toMatch(/couldn't find|not find|no .*match|similar|alternativ/i)
    const r2 = await chat('Order a mushroom burger under ₹400')
    expect((await cart(t)).total).toBe(0)
    expect(r2.events.some((e) => e.event === 'confirmation.required')).toBe(false)
    const r3 = await chat('Get me a Mexican burrito')
    expect((await cart(t)).total).toBe(0)
    expect(r3.events.some((e) => e.event === 'confirmation.required')).toBe(false)
    const r4 = await chat('Order sushi below ₹500')
    expect((await cart(t)).total).toBe(0)
    expect(r4.events.some((e) => e.event === 'confirmation.required')).toBe(false)
    const r5 = await chat('Find a vegan pizza')
    expect((await cart(t)).total).toBe(0)
    expect(r5.events.some((e) => e.event === 'confirmation.required')).toBe(false)
  })
  it('fits a multi-quantity order inside the budget without exceeding it', async () => {
    const t = await user(),
      chat = conversation(t)
    const r = await chat('Order two lemon rice under ₹500')
    const c = await cart(t)
    expect(c.total).toBeLessThanOrEqual(500)
    expect(c.items).toHaveLength(1)
    expect(c.items[0].quantity).toBe(2)
    expect(r.events.some((e) => e.event === 'confirmation.required')).toBe(true)
  })
  it('never selects a peanut dish when peanut is restricted, even for quantity requests', async () => {
    const t = await user({ allergens: ['peanut'] }),
      chat = conversation(t)
    const r = await chat('Order two lemon rice under ₹500')
    expect((await cart(t)).total).toBe(0)
    expect(r.text).toMatch(/no safe exact match|couldn't find|not find|allergen|peanut/i)
    expect(r.events.some((e) => e.event === 'confirmation.required')).toBe(false)
  })
  it('resolves a contextual recommendation ordinal', async () => {
    const t = await user(),
      chat = conversation(t)
    expect((await chat('Find a dosa.')).text).toContain('Which one should I add?')
    const r = await chat('The second one')
    const c = await cart(t)
    expect(c.items).toHaveLength(1)
    expect(c.items[0].quantity).toBe(1)
    expect(r.events.some((e) => e.event === 'confirmation.required')).toBe(true)
  })
  it('treats a spice modification as a replacement, not a quantity change', async () => {
    const t = await user(),
      chat = conversation(t)
    const first = await chat('Order D0001')
    expect(first.events.some((e) => e.event === 'confirmation.required')).toBe(true)
    const r = await chat('Make it less spicy')
    expect(r.text).not.toMatch(/how many/i)
    expect(r.events.some((e) => e.event === 'confirmation.required')).toBe(true)
    const c = await cart(t)
    expect(c.items[0].spice_level).toBeLessThan(5)
  })
})