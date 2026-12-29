import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const base = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'data')
const read = (file) => JSON.parse(readFileSync(join(base, file), 'utf8'))
function parseCsv(text) {
  const rows = []
  const lines = text.split('\n')
  const header = lines[0].split(',')
  for (let l = 1; l < lines.length; l++) {
    const line = lines[l]
    if (!line.trim()) continue
    const fields = []
    let field = ''
    let inQuote = false
    for (const ch of line) {
      if (ch === '"') inQuote = !inQuote
      else if (ch === ',' && !inQuote) { fields.push(field); field = '' }
      else field += ch
    }
    fields.push(field)
    const row = {}
    header.forEach((h, k) => { row[h] = fields[k] === undefined ? '' : fields[k] })
    rows.push(row)
  }
  return rows
}
const parseCsvFile = (file) => parseCsv(readFileSync(join(base, file), 'utf8'))
const validAllergens = ['peanut', 'tree_nut', 'dairy', 'egg', 'soy', 'shellfish', 'gluten']
const validDiets = ['veg', 'egg', 'nonveg']
const validCities = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
const closed = ['R013', 'R026', 'R039', 'R052', 'R065', 'R078', 'R091', 'R104', 'R117']
const expected = {
  restaurants: 120,
  dishes: 3000,
  cities: 6,
  perCity: 20,
  perRestaurant: 25,
  open: 111,
  closed: 9,
  veg: 2032,
  nonveg: 775,
  egg: 193,
  jain: 768,
  allergenLinks: 3133,
  intents: 40,
  spiceZero: 430,
}
const failures = []
function check(name, ok, detail) {
  if (!ok) failures.push(`${name}: ${detail ?? 'failed'}`)
}
async function main() {
  const restaurants = read('restaurants.json')
  const dishes = read('dishes.json')
  const intents = read('intents.json')
  const restCsv = await parseCsvFile('restaurants.csv')
  const dishCsv = await parseCsvFile('dishes.csv')
  check('restaurants count', restaurants.length === expected.restaurants, String(restaurants.length))
  check('dishes count', dishes.length === expected.dishes, String(dishes.length))
  check('intents count', intents.length === expected.intents, String(intents.length))
  check('unique restaurant ids', new Set(restaurants.map((r) => r.id)).size === restaurants.length, 'dup')
  check('unique dish ids', new Set(dishes.map((d) => d.id)).size === dishes.length, 'dup')
  check('restaurant id range R001-R120', restaurants.every((r, i) => r.id === 'R' + String(i + 1).padStart(3, '0')), 'range')
  check('dish id range D0001-D3000', dishes.every((d, i) => d.id === 'D' + String(i + 1).padStart(4, '0')), 'range')
  const byCity = {}
  for (const r of restaurants) {
    check('valid city', validCities.includes(r.city), r.city + ' ' + r.id)
    byCity[r.city] = (byCity[r.city] || 0) + 1
    check('closed list authoritative', !closed.includes(r.id) === r.is_open, 'mismatch ' + r.id)
  }
  for (const [city, count] of Object.entries(byCity)) check('20 restaurants per city', count === expected.perCity, city + '=' + count)
  check('6 cities', Object.keys(byCity).length === expected.cities, String(Object.keys(byCity).length))
  const byRest = {}
  for (const d of dishes) {
    check('valid dish diet', validDiets.includes(d.veg_type), d.veg_type + ' ' + d.id)
    check('valid spice 0-5', d.spice_level >= 0 && d.spice_level <= 5, d.spice_level + ' ' + d.id)
    check('valid price', Number.isInteger(d.price) && d.price > 0, d.price + ' ' + d.id)
    check('restaurant relationship', restaurants.some((r) => r.id === d.restaurant_id), d.restaurant_id + ' ' + d.id)
    byRest[d.restaurant_id] = (byRest[d.restaurant_id] || 0) + 1
    for (const a of d.allergens) check('valid allergen', validAllergens.includes(a), a + ' ' + d.id)
  }
  for (const [rid, count] of Object.entries(byRest)) check('25 dishes per restaurant', count === expected.perRestaurant, rid + '=' + count)
  check('open restaurants', restaurants.filter((r) => r.is_open).length === expected.open, String(restaurants.filter((r) => r.is_open).length))
  check('closed restaurants', restaurants.filter((r) => !r.is_open).length === expected.closed, String(restaurants.filter((r) => !r.is_open).length))
  check('veg dishes', dishes.filter((d) => d.veg_type === 'veg').length === expected.veg, String(dishes.filter((d) => d.veg_type === 'veg').length))
  check('nonveg dishes', dishes.filter((d) => d.veg_type === 'nonveg').length === expected.nonveg, String(dishes.filter((d) => d.veg_type === 'nonveg').length))
  check('egg dishes', dishes.filter((d) => d.veg_type === 'egg').length === expected.egg, String(dishes.filter((d) => d.veg_type === 'egg').length))
  check('jain dishes', dishes.filter((d) => d.jain_friendly).length === expected.jain, String(dishes.filter((d) => d.jain_friendly).length))
  const links = dishes.flatMap((d) => d.allergens.length)
  check('allergen associations', links.reduce((a, b) => a + b, 0) === expected.allergenLinks, String(links.reduce((a, b) => a + b, 0)))
  check('spice level 0 dishes', dishes.filter((d) => d.spice_level === 0).length === expected.spiceZero, String(dishes.filter((d) => d.spice_level === 0).length))
  check('intents unique ids', new Set(intents.map((i) => i.id)).size === intents.length, 'dup')
  check('json/csv restaurant count', restCsv.length === restaurants.length, restCsv.length + ' vs ' + restaurants.length)
  check('json/csv dish count', dishCsv.length === dishes.length, dishCsv.length + ' vs ' + dishes.length)
  const restByIdCsv = Object.fromEntries(restCsv.map((r) => [r.id, r]))
  for (const r of restaurants) {
    const c = restByIdCsv[r.id]
    check('csv restaurant ' + r.id, !!c && c.name === r.name && c.city === r.city && String(c.is_open).toLowerCase() === String(r.is_open), r.id)
  }
  const dishByIdCsv = Object.fromEntries(dishCsv.map((d) => [d.id, d]))
  for (const d of dishes) {
    const c = dishByIdCsv[d.id]
    const csvAllergen = (c.allergens || '').split(';').filter(Boolean).map((x) => x.trim())
    check('csv dish ' + d.id, !!c && c.name === d.name && c.restaurant_id === d.restaurant_id && String(c.price) === String(d.price) && JSON.stringify(csvAllergen.sort()) === JSON.stringify(d.allergens.sort()), d.id)
  }
  if (failures.length) {
    console.error('DATASET VERIFICATION FAILED')
    failures.forEach((f) => console.error(' - ' + f))
    process.exitCode = 1
  } else {
    console.log('Dataset verification passed: ' + expected.restaurants + ' restaurants, ' + expected.dishes + ' dishes, ' + expected.intents + ' intents.')
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
