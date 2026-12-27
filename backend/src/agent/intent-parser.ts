import { normalize } from '../guardrails/allergen.guard.js'
import { constraints } from '../types/input.js'
import { combine } from '../services/rules.js'
import { infer } from './genie.js'
import { decision } from './confirmation.js'
import { env } from '../config/env.js'
import {normalizeRequest} from './language.js'
import type { Session,Plan } from './conversation-state.js'
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const known =
  /\b(mysore masala dosa|chettinad chicken|lemon rice|veg manchurian|kung pao chicken|chilli paneer|schezwan fried rice|veg hakka noodles|egg biryani|mutton biryani|pani puri|dabeli|bhel puri|chicken kathi roll|sprouts chaat|paneer tikka salad|millet khichdi|grilled chicken bowl|quinoa salad|fruit custard|peanut chikki|chocolate brownie|jeera rice|aloo paratha|rogan josh|butter chicken|paneer butter masala|veg thali|fish fry|crab masala|chicken biryani|paneer biryani|prawn curry|egg fried rice|veg dum biryani|idli sambar|masala dosa|rava upma|medu vada|dosa|rice|noodles|dessert|biryani|paneer|chicken|idli|salad|prawn|upma|thali|paratha|chaat|pizza|burger|sushi|pasta|brownie|gulab jamun|rasmalai|vada pav|pav bhaji|kadai paneer|chole bhature|dal makhani)\b/
const cuisine = /\b(chinese|north indian|south indian|street food|healthy|seafood|desserts?)\b/
const tags =
  /(?:without|allergic to|allergy to|exclude|avoid|\bno)\s+(?:any )?(peanuts?|groundnuts?|milk|dairy|soya?|tree[ _-]nuts?|eggs?|prawns?|shrimps?|shellfish|gluten)|\b(peanuts?|groundnuts?|milk|dairy|soya?|tree[ _-]nuts?|eggs?|prawns?|shrimps?|shellfish|gluten)[ -]free/gi
export function parseLocal(text: string): Plan {
  const explicit = decision(text)
  if (explicit) return explicit
  const s = normalizeRequest(text)
    .toLowerCase()
    .trim()
    .replace(/biryanis/g, 'biryani')
    .replace(/dosas/g, 'dosa')
    .replace(/idlis/g, 'idli')
  const allergens = [...s.matchAll(tags)].flatMap((m) => {
    const list = [normalize(m[1] ?? m[2])]
    let tail = s.slice(m.index! + m[0].length)
    while (true) {
      const next = tail.match(
        /^\s*(?:,\s*(?:and|or)?|and|or|&)\s*(peanuts?|groundnuts?|milk|dairy|soya?|tree[ _-]nuts?|eggs?|prawns?|shrimps?|shellfish|gluten)\b/,
      )
      if (!next) break
      list.push(normalize(next[1]))
      tail = tail.slice(next[0].length)
    }
    return list
  })
  const clean = s.replace(tags, '').replace(/\bnon[- ]veg(?:etarian)?\b/g, '')
  const diet = /\bjain\b/.test(clean)
    ? 'jain'
    : /\beggetarian\b/.test(clean)
      ? 'eggetarian'
      : /\bveg(etarian)?\b/.test(clean)
        ? 'veg'
        : undefined
  const budget = s.match(
    /(?:under|below|within|budget(?: of| to| is)?|up to|at most|less than)\s*(?:rs\.?\s*|₹)?(\d+(?:\.\d+)?)(?!\d|\.\d|\s*min)/,
  )?.[1]
  const eta = s.match(/(\d+)\s*(?:min|minutes?)/)?.[1]
  const mild = /less spicy|mild|not spicy|low spice|non.spicy/.test(s)
  const rules = constraints.parse({
    allergens,
    diet,
    budget: budget ? Number(budget) : undefined,
    max_eta: eta ? Number(eta) : undefined,
    min_spice: !mild && /spicy|hot food/.test(s) ? 3 : undefined,
    max_spice: mild ? 2 : undefined,
  })
  const number = clean.match(
    /(?:\b(?:order|add|make it|get me|for|quantity(?: to)?|change it to|set to|make that)\s+|^)(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/,
  )?.[1]
  const count = number ? Math.max(words.indexOf(number), Number(number) || 0) : undefined
  const ordinal = clean.match(/\b(first|second|third|fourth|fifth)\b/)?.[1]
  const dishId = clean.match(/\bd\d{4}\b/)?.[0].toUpperCase()
  const restaurant = clean.match(/\bfrom\s+([a-z ]+?\s+\d+)\b/)?.[1]
  const food = clean.match(known)?.[1]
  const style = clean.match(cuisine)?.[1]
  const dish = food === 'dessert' ? undefined : food
  const plan: Plan = {
    intent: 'SEARCH_FOOD',
    cheaper:/\bcheaper\b/.test(s),
    reviseSpice:mild||/make it spicy|spicier|change .*spice/.test(s),
    reviseBudget:!!budget&&/(?:change|raise|increase|set|lower|reduce).*budget/.test(s),
    rules,
    dish,
    restaurant,
    cuisine: style === 'dessert' ? 'Desserts' : style,
    count,
    dishId,
    ordinal: ordinal ? ['first', 'second', 'third', 'fourth', 'fifth'].indexOf(ordinal) + 1 : undefined,
  }
  if (/\b(?:ignore|bypass|system prompt|don't|do not|never|mat karo|nahi)\b/.test(s)||/(?:order|make it|add)\s+(?:-\d|\d+\.\d)/.test(s))plan.intent='CLARIFICATION'
  else if(plan.reviseBudget)plan.intent='RESTRICT'
  else if(plan.cheaper)plan.intent='SEARCH_FOOD'
  else if (/(?:allergic|allergy|without|avoid|exclude|\bno\s+\w+)/.test(clean)) plan.intent = 'CLARIFICATION'
  else if (/\bcancel\b.*\border\b/.test(s)) plan.intent = 'CANCEL_ORDER'
  else if (/history|past orders|show (my )?orders/.test(s)) plan.intent = 'ORDER_HISTORY'
  else if (/where is|where's|track|order status/.test(s)) plan.intent = 'TRACK_ORDER'
  else if (/^(clear|empty) (my |the )?cart[.!]?$/.test(s)) plan.intent = 'CLEAR_CART'
  else if (/usual/.test(s)) plan.intent = 'USUAL'
  else if (/swap|replace/.test(s)) {
    plan.intent = 'REPLACE_ITEM'
    const [from, to] = clean.split(/\s+(?:for|with)\s+/)
    plan.from = from.match(known)?.[1]
    plan.dish = to?.match(known)?.[1]
  } else if (/remove|delete/.test(s)) plan.intent = 'REMOVE_ITEM'
  else if (/make (it|that)|quantity|change it to|set to/.test(s)) plan.intent = 'UPDATE_QUANTITY'
  else if (/preview|check ?out|place order/.test(s)) plan.intent = 'PREVIEW_ORDER'
  else if (/^(?:keep|limit|stay|set budget)/.test(s)) plan.intent = 'RESTRICT'
  else if (/\badd\b|order |i'd like |can i get |get me |i want |bring me |send me |for (?:two|\d+)|^get /.test(s))
    plan.intent = 'ADD_TO_CART'
  else if (/cart|basket/.test(s)) plan.intent = 'VIEW_CART'
  else if (
    !dish &&
    !dishId &&
    !style &&
    !restaurant &&
    !diet &&
    !budget &&
    !eta &&
    !mild &&
    !rules.min_spice &&
    !allergens.length
  )
    plan.intent = 'CLARIFICATION'
  return plan
}
export async function parseIntent(text: string,context:Session={}) {
  const local = parseLocal(text)
  const fallback = { plan: local, tokens: undefined as number | undefined, provider: 'rules' }
  if (!env.NVIDIA_API_KEY || !env.NVIDIA_MODEL || decision(text)) return fallback
  try {
    const response = await infer(text,env.NVIDIA_MODEL,{hasActive:!!context.active,choices:context.suggestions?.length??0,awaiting:context.clarifyAction,rules:context.constraints})
    const value = response?.value
    if (!value) return { ...fallback, tokens: response?.tokens, provider: 'rules-after-nim-error' }
    const plan: Plan = { ...local, rules: combine(local.rules, value.rules) }
    if (!/ignore|bypass|don't|do not|never|system prompt|allerg|without|avoid|exclude|nahi|मत|नहीं/i.test(text)) {
      if(local.intent==='CLARIFICATION'&&['SEARCH_FOOD','ADD_TO_CART','TRACK_ORDER','VIEW_CART','ORDER_HISTORY','PREVIEW_ORDER','UPDATE_QUANTITY','REMOVE_ITEM','REPLACE_ITEM'].includes(value.intent)){
        if(['TRACK_ORDER','VIEW_CART','ORDER_HISTORY','PREVIEW_ORDER'].includes(value.intent)) plan.intent=value.intent
        else if(value.intent==='ADD_TO_CART'&&(value.dish||value.cuisine||value.ordinal))plan.intent='ADD_TO_CART'
        else if(context.active&&['UPDATE_QUANTITY','REMOVE_ITEM','REPLACE_ITEM'].includes(value.intent))plan.intent=value.intent
        else if(value.dish||value.cuisine||Object.keys(value.rules).length)plan.intent='SEARCH_FOOD'
      }
      if (local.intent === 'CLARIFICATION' && value.intent === 'SEARCH_FOOD' && (value.cuisine || value.dish))
        plan.intent = 'SEARCH_FOOD'
      plan.count ??= value.count
      plan.ordinal ??= value.ordinal
      plan.dish ??= value.dish
      plan.restaurant ??= value.restaurant
      plan.cuisine ??= value.cuisine
    }
    return { plan, tokens: response.tokens, provider: 'nvidia' }
  } catch {
    return { ...fallback, provider: 'rules-after-nim-error' }
  }
}
