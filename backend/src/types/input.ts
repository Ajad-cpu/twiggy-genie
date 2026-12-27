import { z } from 'zod'
import { allergen } from '../guardrails/allergen.guard.js'
export const centers = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
}
export const city = z.enum(['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'])
export const diet = z.enum(['veg', 'jain', 'eggetarian', 'nonveg', 'VEG', 'JAIN', 'EGGETARIAN', 'NONVEG'])
export const money = z.number().positive().max(1000000).multipleOf(0.01)
export const allergens = z.array(allergen).max(20)
export const profile = z.strictObject({
  displayName:z.string().trim().min(1).max(64).optional(),
  preferredCuisine:z.string().trim().min(1).max(60).nullable().optional(),
  preferredSpice:z.number().int().min(0).max(5).nullable().optional(),
  memoryEnabled:z.boolean().optional(),
  city,
  diet,
  allergens: allergens.default([]),
  budget: money.nullable().optional(),
})
export const address = z.strictObject({
  label: z.string().trim().min(1).max(180),
  city,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().optional(),
})
export const quantity = z.number().int().min(1).max(99)
export const dishId = z.string().regex(/^D\d{4}$/)
export const restaurantId = z.string().regex(/^R\d{3}$/)
const spice = z.number().int().min(0).max(5)
export const constraints = z.strictObject({
  diet: diet.optional(),
  allergens: allergens.optional(),
  budget: money.optional(),
  max_eta: z.number().int().min(1).max(600).optional(),
  min_spice: spice.optional(),
  max_spice: spice.optional(),
  jain_friendly: z.boolean().optional(),
})
export type Rules = z.infer<typeof constraints>
export const search = constraints.extend({
  revise_spice:z.boolean().optional(),
  sort:z.enum(['rating','price','eta','recommended']).optional(),
  max_eta_minutes:z.number().int().min(1).max(600).optional(),
  exclude_allergens:allergens.optional(),
  classification:z.enum(['veg','nonveg','egg']).optional(),
  dish_id: dishId.optional(),
  city: city.optional(),
  cuisine: z.string().max(70).optional(),
  dish_name: z.string().max(100).optional(),
  restaurant_name: z.string().max(100).optional(),
  q: z.string().max(100).optional(),
  max_price: money.optional(),
  min_price: z.number().nonnegative().optional(),
  min_rating: z.number().min(0).max(5).optional(),
  spice_level: spice.optional(),
  is_open: z.boolean().optional(),
  page: z.number().int().min(1).max(10000).optional(),
  limit: z.number().int().min(1).max(100).optional(),
})
export type Search = z.infer<typeof search>
export const add = constraints.extend({
  dish_id: dishId,
  quantity: quantity.default(1),
  replace_cart: z.boolean().optional(),
})
export const replace = constraints.extend({
  dish_id: dishId,
  new_dish_id: dishId,
  quantity: quantity.optional(),
})
export const confirmation = z.strictObject({ confirmation_id: z.string().min(1).max(160) })
export const orderKey = z.strictObject({ order_id: z.string().min(1).max(100) })
