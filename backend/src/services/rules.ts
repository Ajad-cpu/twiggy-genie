import type { Diet } from '@prisma/client'
import { allergens, constraints, type Rules } from '../types/input.js'
import { stricter, permitted } from '../guardrails/diet.guard.js'
import { conflicts } from '../guardrails/allergen.guard.js'
import { check } from '../utils/errors.js'
import { eta, available } from '../guardrails/availability.guard.js'
import { profileFor } from './profile.js'
import { budgetFor } from '../guardrails/budget.guard.js'
import type { Tx } from '../config/db.js'
import type { Prisma } from '@prisma/client'
export type DishRow = Prisma.DishGetPayload<{ include: { restaurant: true; allergens: true } }>
const min = (x?: number, y?: number) => (x === undefined ? y : y === undefined ? x : Math.min(x, y))
export function combine(a: Rules, b: Rules): Rules {
  const diet = stricter(
    (a.diet?.toUpperCase() ?? 'NONVEG') as Diet,
    b.diet?.toUpperCase() as Diet | undefined,
  )
  return {
    diet: a.jain_friendly || b.jain_friendly ? 'JAIN' : diet,
    allergens: [...new Set([...(a.allergens ?? []), ...(b.allergens ?? [])])].sort(),
    budget: min(a.budget, b.budget),
    max_eta: min(a.max_eta, b.max_eta),
    max_spice: min(a.max_spice, b.max_spice),
    min_spice: Math.max(a.min_spice ?? 0, b.min_spice ?? 0),
  }
}
export async function context(tx: Tx, userId: string, extra: Rules = {}, independent=false,reviseSpice=false) {
  const p = await profileFor(userId, tx)
  check(p.address, 'ADDRESS_REQUIRED', 'Choose a delivery address.')
  const cart = await tx.cart.findUniqueOrThrow({
    where: { userId },
    include: { items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
  })
  const prior=independent?{}:constraints.parse(cart.constraints)
  if(reviseSpice){delete prior.min_spice;delete prior.max_spice}
  const stored = combine(prior, extra)
  const rules = combine(stored, { diet: p.diet, allergens: allergens.parse(p.allergens) })
  const budget = independent?p.budget:await budgetFor(tx, userId, cart.id, p)
  return { p, address: p.address, cart, stored, rules, budget }
}
export type Context = Awaited<ReturnType<typeof context>>
export function validateDish(c: Context, d: DishRow) {
  available(d.restaurant, c.address.city)
  check(d.available, 'DISH_UNAVAILABLE', 'This dish is unavailable.')
  check(permitted(c.rules.diet as Diet, d), 'DIET_VIOLATION', 'This dish conflicts with your diet.')
  check(
    !conflicts(c.rules.allergens ?? [], d),
    'ALLERGEN_DETECTED',
    'This dish conflicts with your allergies.',
  )
  check(
    d.spiceLevel >= (c.rules.min_spice ?? 0) && d.spiceLevel <= (c.rules.max_spice ?? 5),
    'SPICE_LIMIT',
    'This dish falls outside the requested spice range.',
  )
  const minutes = eta(d.restaurant, c.address, d.prepMinutes)
  check(
    minutes <= (c.rules.max_eta ?? Infinity),
    'ETA_EXCEEDED',
    'Estimated delivery exceeds your time limit.',
  )
  return minutes
}
export function dishInfo(d: DishRow, minutes: number) {
  return {
    dish_id: d.id,
    id: d.id,
    name: d.name,
    restaurant_id: d.restaurantId,
    restaurant_name: d.restaurant.name,
    cuisine: d.restaurant.cuisine,
    price: d.pricePaise / 100,
    veg_type: d.vegType.toLowerCase(),
    jain_friendly: d.jainFriendly,
    allergens: d.allergens.map((a) => a.name).sort(),
    spice_level: d.spiceLevel,
    prep_minutes: d.prepMinutes,
    rating: d.rating,
    eta_minutes: minutes,
  }
}
