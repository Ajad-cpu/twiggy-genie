import { z } from 'zod'
const text = z.string(),
  num = z.number(),
  bool = z.boolean()
const dish = z.looseObject({
  dish_id: text,
  restaurant_id: text,
  name: text,
  price: num,
  veg_type: text,
  allergens: z.array(text),
  jain_friendly: bool,
  eta_minutes: num,
  spice_level: num,
})
const restaurant = z.looseObject({
  restaurant_id: text,
  name: text,
  city: text,
  cuisine: text,
  rating: num,
  is_open: bool,
})
export const results = z.looseObject({
  restaurants: z.array(restaurant),
  dishes: z.array(dish),
  page: num,
  total_dishes: num,
  total_restaurants: num,
})
export const cart = z.looseObject({
  items: z.array(dish.extend({ quantity: num, line_total: num })),
  total: num,
  subtotal: num,
  eta_minutes: num,
  cart_version: num,
  simulated: bool,
  extra_charges: num.optional(),
  issue: text.optional(),
  affected: z.array(z.looseObject({ dish_id: text, name: text, reason: text })).optional(),
  constraints: z.looseObject({}).optional(),
})
export const previewResult = cart.extend({
  confirmation_id: text,
  expires_at: text,
  high_value_required: bool,
  challenge: text.nullable(),
})
export const order = z.looseObject({
  order_id: text,
  restaurant_id: text,
  total: num,
  status: z.enum(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
  items: z.array(z.looseObject({ dish_id: text, name: text, quantity: num, price: num })),
  simulated: bool,
})
export const orders = z.object({ orders: z.array(order) })
export const user = z.looseObject({
  diet: text,
  allergens: z.array(text),
  budget: num.nullable(),
  city: text.optional(),
  version: num,
})
const freq = z.array(z.object({ value: text, count: num }))
export const memory = z.object({
  dishes: freq,
  cuisines: freq,
  restaurants: freq,
  average_order: num.nullable(),
  spice: text.nullable(),
  typical_hour_ist: text.nullable(),
})
