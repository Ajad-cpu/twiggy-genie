import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { db } from '../backend/src/config/db.js'
import { city, profile, restaurantId, dishId, allergens } from '../backend/src/types/input.js'
const read = (file: string): unknown =>
  JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url), 'utf8'))
const rating = z.number().min(0).max(5)
const restaurants = z
  .array(
    z.object({
      id: restaurantId,
      name: z.string(),
      city,
      cuisine: z.string(),
      description: z.string(),
      lat: z.number(),
      lng: z.number(),
      rating,
      open_hours: z.string(),
      is_open: z.boolean(),
      price_band: z.number().int().min(1).max(4),
    }),
  )
  .length(120)
  .parse(read('restaurants'))
const dishes = z
  .array(
    z.object({
      id: dishId,
      name: z.string(),
      restaurant_id: restaurantId,
      veg_type: z.enum(['veg', 'egg', 'nonveg']),
      jain_friendly: z.boolean(),
      spice_level: z.number().int().min(0).max(5),
      allergens,
      price: z.number().int().positive(),
      prep_minutes: z.number().int().nonnegative(),
      rating,
    }),
  )
  .length(3000)
  .parse(read('dishes'))
const intents = z
  .array(
    z.object({
      id: z.number().int(),
      profile,
      text: z.string().min(1),
      expect: z.record(z.string(), z.unknown()),
    }),
  )
  .length(40)
  .parse(read('intents'))
assert.equal(new Set(intents.map((x) => x.id)).size, 40)
assert.equal(new Set(restaurants.map((r) => r.city)).size, 6)
restaurants.forEach((r, i) => {
  assert.equal(r.id, 'R' + String(i + 1).padStart(3, '0'))
  assert.equal(dishes.filter((d) => d.restaurant_id === r.id).length, 25)
})
dishes.forEach((d, i) => assert.equal(d.id, 'D' + String(i + 1).padStart(4, '0')))
const places = restaurants.map(({ open_hours, is_open, price_band, ...r }) => ({
  ...r,
  openHours: open_hours,
  isOpen: is_open,
  priceBand: price_band,
}))
const menu = dishes.map((d) => ({
  id: d.id,
  name: d.name,
  rating: d.rating,
  restaurantId: d.restaurant_id,
  vegType: z.enum(['VEG', 'EGG', 'NONVEG']).parse(d.veg_type.toUpperCase()),
  jainFriendly: d.jain_friendly,
  spiceLevel: d.spice_level,
  pricePaise: d.price * 100,
  prepMinutes: d.prep_minutes,
}))
const tags = dishes.flatMap((d) => d.allergens.map((name) => ({ dishId: d.id, name })))
async function seed() {
  await db.$transaction(
    async (tx) => {
      // Refuse to overwrite conflicting catalogue rows. Verify every seeded value.
      await tx.restaurant.createMany({ data: places, skipDuplicates: true })
      await tx.dish.createMany({ data: menu, skipDuplicates: true })
      await tx.dishAllergen.createMany({ data: tags, skipDuplicates: true })
      const stored = await tx.restaurant.findMany({
        where: { id: { in: places.map((r) => r.id) } },
        orderBy: { id: 'asc' },
      })
      const rows = await tx.dish.findMany({
        where: { id: { in: menu.map((d) => d.id) } },
        orderBy: { id: 'asc' },
        include: { allergens: true },
      })
      for (const [i, r] of stored.entries()) assert.deepEqual({ ...r, ...places[i] }, r)
      for (const [i, d] of rows.entries()) {
        assert.deepEqual({ ...d, ...menu[i] }, d)
        assert.deepEqual(d.allergens.map((a) => a.name).sort(), dishes[i].allergens.sort())
      }
      assert.equal(stored.length, 120)
      assert.equal(rows.length, 3000)
      console.log({
        restaurants: await tx.restaurant.count(),
        dishes: await tx.dish.count(),
        cities: new Set(stored.map((r) => r.city)).size,
        intents: intents.length,
        allergenLinks: tags.length,
      })
    },
    { timeout: 90000 },
  )
}
seed()
  .catch(() => {
    console.error('Seed failed. Check database connectivity, migrations and conflicting catalogue records.')
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
