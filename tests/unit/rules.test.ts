import { it, expect } from 'vitest'
import { normalize } from '../../backend/src/guardrails/allergen.guard.js'
import { eta } from '../../backend/src/guardrails/availability.guard.js'
import { parseLocal } from '../../backend/src/agent/intent-parser.js'
import { combine } from '../../backend/src/services/rules.js'
it('normalizes aliases', () => {
  expect(
    ['peanuts', 'groundnuts', 'milk', 'soya', 'tree nuts', 'eggs', 'prawns', 'shrimp'].map(normalize),
  ).toEqual(['peanut', 'peanut', 'dairy', 'soy', 'tree_nut', 'egg', 'shellfish', 'shellfish'])
})
it('includes Haversine road time and prep', () => {
  expect(eta({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, 10)).toBe(444)
})
it('keeps the strongest limits', () => {
  expect(
    combine({ budget: 400, diet: 'JAIN', max_spice: 0 }, { budget: 500, diet: 'nonveg', max_spice: 3 }),
  ).toMatchObject({ budget: 400, diet: 'JAIN', max_spice: 0 })
})
it('extracts quantity and restrictions independently', () => {
  expect(
    parseLocal('order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian'),
  ).toMatchObject({
    intent: 'ADD_TO_CART',
    rules: { min_spice: 3, budget: 300, max_eta: 30, allergens: ['peanut'], diet: 'veg' },
  })
  expect(parseLocal('no peanuts, milk or eggs').rules.allergens).toEqual(['peanut', 'dairy', 'egg'])
  expect(parseLocal('make it two').count).toBe(2)
  expect(parseLocal('order 10 paneer biryanis for the office')).toMatchObject({
    dish: 'paneer biryani',
    count: 10,
  })
  expect(parseLocal('yes').intent).toBe('CONFIRM_ORDER')
})
