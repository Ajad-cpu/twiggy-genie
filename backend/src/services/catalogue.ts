import { db } from '../config/db.js'
import { restaurantInfo } from '../guardrails/injection.guard.js'
import { check, Fault } from '../utils/errors.js'
import { context, validateDish, dishInfo, type Context } from './rules.js'
import type { Search } from '../types/input.js'
const match = (s: string, q?: string) => !q || s.toLowerCase().includes(q.trim().toLowerCase())
export async function restaurant(userId: string, id: string) {
  const c = await context(db, userId)
  const r = await db.restaurant.findFirst({ where: { id, city: c.address.city } })
  check(r, 'RESTAURANT_NOT_FOUND', 'Restaurant unavailable in this city.', 404)
  return restaurantInfo(r)
}
export async function catalogue(
  userId: string,
  f: Search = {},
  id?: string,
  mode: 'both' | 'restaurants' | 'dishes' = 'both',
  groupContext?: Context,
) {
  check(!f.max_eta||!f.max_eta_minutes||f.max_eta===f.max_eta_minutes,'INVALID_INPUT','Conflicting ETA filters.')
  check(!f.allergens||!f.exclude_allergens||[...new Set(f.allergens)].sort().join() === [...new Set(f.exclude_allergens)].sort().join(),'INVALID_INPUT','Conflicting allergen filters.')
  f={...f,max_eta:f.max_eta??f.max_eta_minutes,allergens:f.allergens??f.exclude_allergens}
  const c = groupContext ?? await context(db, userId, f,false,f.revise_spice)
  check(
    !f.city || f.city === c.address.city,
    'CITY_MISMATCH',
    'Change your delivery address to search that city.',
  )
  const places = await db.restaurant.findMany({
    where: { id, city: c.address.city, isOpen: id ? undefined : (f.is_open ?? true) },
    orderBy: { id: 'asc' },
  })
  if (id) {
    check(places[0], 'RESTAURANT_NOT_FOUND', 'Restaurant unavailable in this city.', 404)
    check(places[0].isOpen, 'RESTAURANT_CLOSED', 'The restaurant is closed.')
  }
  const eligible = places.filter(
    (r) =>
      match(r.cuisine, f.cuisine) &&
      match(r.name, f.restaurant_name) &&
      r.rating >= (mode === 'dishes' ? 0 : (f.min_rating ?? 0)),
  )
  const rows = await db.dish.findMany({
    where: { id: f.dish_id, restaurantId: { in: eligible.map((r) => r.id) }, available: true },
    include: { allergens: true, restaurant: true },
  })
  const ranked = rows
    .flatMap((d) => {
      const r = d.restaurant
      if (
        (f.classification && f.classification!==d.vegType.toLowerCase()) ||
        !match(d.name, f.dish_name) ||
        ![r.name, d.name, r.cuisine].some((s) => match(s, f.q)) ||
        (mode === 'dishes' && d.rating < (f.min_rating ?? 0)) ||
        d.pricePaise / 100 < (f.min_price ?? 0) ||
        d.pricePaise / 100 >
          Math.min(f.max_price ?? Infinity, c.rules.budget ?? Infinity, c.budget ?? Infinity) ||
        (f.spice_level !== undefined && d.spiceLevel !== f.spice_level)
      )
        return []
      try {
        const item = dishInfo(d, validateDish(c, d))
        const exact = Number(d.name.toLowerCase() === (f.dish_name ?? f.q)?.toLowerCase())
        return [{ item, r, score: exact * 20 + d.rating + r.rating }]
      } catch (e) {
        if (e instanceof Fault) return []
        throw e
      }
    })
    .sort(
      (a, b) =>
        b.score - a.score || a.item.eta_minutes - b.item.eta_minutes || a.item.id.localeCompare(b.item.id),
    )
  const found =
    f.is_open === false
      ? eligible.map(restaurantInfo)
      : [...new Map(ranked.map((x) => [x.r.id, restaurantInfo(x.r)])).values()]
  const cards=found.filter(r=>r.is_open||!f.q||match(r.name,f.q)||match(r.cuisine,f.q)).map(r=>{
    const dishes=ranked.filter(x=>x.r.id===r.id).map(x=>x.item)
    return {...r,from_price:dishes.length?Math.min(...dishes.map(x=>x.price)):null,eta_minutes:dishes.length?Math.min(...dishes.map(x=>x.eta_minutes)):null,compatible:dishes.length}
  })
  if(f.sort==='rating')cards.sort((a,b)=>b.rating-a.rating)
  if(f.sort==='price')cards.sort((a,b)=>(a.from_price??Infinity)-(b.from_price??Infinity))
  if(f.sort==='eta')cards.sort((a,b)=>(a.eta_minutes??Infinity)-(b.eta_minutes??Infinity))
  const page = f.page ?? 1,
    limit = f.limit ?? 25,
    start = (page - 1) * limit
  const restaurants = cards.slice(start, start + limit)
  const dishes = (
    mode === 'restaurants'
      ? ranked.filter((x) => restaurants.some((r) => r.id === x.r.id)).slice(0, limit)
      : ranked.slice(start, start + limit)
  ).map((x) => x.item)
  return { restaurants, dishes, page, limit, total_restaurants: cards.length, total_dishes: ranked.length }
}
