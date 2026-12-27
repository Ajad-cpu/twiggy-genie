import { z } from 'zod'
const alias: Record<string, string> = {
  peanuts: 'peanut',
  groundnuts: 'peanut',
  groundnut: 'peanut',
  milk: 'dairy',
  soya: 'soy',
  tree_nuts: 'tree_nut',
  eggs: 'egg',
  prawns: 'shellfish',
  prawn: 'shellfish',
  shrimp: 'shellfish',
  shrimps: 'shellfish',
}
export function normalize(s: string) {
  const key = s.toLowerCase().trim().replace(/[ -]+/g, '_')
  return Object.hasOwn(alias, key) ? alias[key] : key
}
export const allergen = z
  .string()
  .max(40)
  .transform(normalize)
  .pipe(z.enum(['peanut', 'tree_nut', 'dairy', 'egg', 'soy', 'shellfish', 'gluten']))
export function conflicts(restricted: string[], dish: { allergens: { name: string }[]; vegType: string }) {
  return (
    dish.allergens.some((a) => restricted.includes(normalize(a.name))) ||
    (dish.vegType === 'EGG' && restricted.includes('egg'))
  )
}
