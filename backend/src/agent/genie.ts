import OpenAI from 'openai'
import { z } from 'zod'
import { env } from '../config/env.js'
import { constraints, quantity } from '../types/input.js'
import { prompt } from './prompt.js'
const extracted = z.strictObject({
  intent: z.enum([
    'SEARCH_FOOD',
    'ADD_TO_CART',
    'UPDATE_QUANTITY',
    'REMOVE_ITEM',
    'REPLACE_ITEM',
    'VIEW_CART',
    'PREVIEW_ORDER',
    'TRACK_ORDER',
    'ORDER_HISTORY',
    'CLARIFICATION',
  ]),
  dish: z.string().trim().min(1).max(80).optional(),
  restaurant: z.string().max(80).optional(),
  cuisine: z.string().max(60).optional(),
  ordinal: quantity.optional(),
  count: quantity.optional(),
  rules: constraints.default({}),
})
export function provider() {
  return new OpenAI({
    baseURL: env.NVIDIA_BASE_URL,
    apiKey: env.NVIDIA_API_KEY,
    timeout: 12000,
    maxRetries: 1,
  })
}
export async function infer(message: string, model = env.NVIDIA_MODEL, context:object={}) {
  if (!env.NVIDIA_API_KEY || !model) return
  const result = await provider().chat.completions.create({
    model,
    temperature: 0,
    max_tokens: 320,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: JSON.stringify({context,message}) },
    ],
    response_format: { type: 'json_object' },
  })
  const value = extracted.safeParse(JSON.parse(result.choices[0].message.content ?? '{}'))
  return { value: value.success ? value.data : undefined, tokens: result.usage?.total_tokens }
}
