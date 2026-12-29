import { normalize } from '../guardrails/allergen.guard.js'
import { constraints } from '../types/input.js'
import { combine } from '../services/rules.js'
import { infer } from './genie.js'
import { decision } from './confirmation.js'
import { env } from '../config/env.js'
import { normalizeRequest } from './language.js'
import type { Session, Plan } from './conversation-state.js'
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const known =
  /\b(mysore masala dosa|chettinad chicken|lemon rice|veg manchurian|kung pao chicken|chilli paneer|schezwan fried rice|veg hakka noodles|egg biryani|mutton biryani|pani puri|dabeli|bhel puri|chicken kathi roll|sprouts chaat|paneer tikka salad|millet khichdi|grilled chicken bowl|quinoa salad|fruit custard|peanut chikki|chocolate brownie|jeera rice|aloo paratha|rogan josh|butter chicken|paneer butter masala|veg thali|fish fry|crab masala|chicken biryani|paneer biryani|prawn curry|egg fried rice|veg dum biryani|idli sambar|masala dosa|rava upma|medu vada|dosa|rice|noodles|dessert|biryani|paneer|chicken|idli|salad|prawn|upma|thali|paratha|chaat|pizza|burger|sushi|pasta|brownie|gulab jamun|rasmalai|vada pav|pav bhaji|kadai paneer|chole bhature|dal makhani|croissant|bagel|muffin|donut|cookie|cake|pastry)\b/
const cuisine = /\b(chinese|north indian|south indian|street food|healthy|seafood|desserts?)\b/
const tags =
  /(?:without|allergic to|allergy to|exclude|avoid|\bno)\s+(?:any )?(peanuts?|groundnuts?|milk|dairy|soya?|tree[ _-]nuts?|eggs?|prawns?|shrimps?|shellfish|gluten)|\b(peanuts?|groundnuts?|milk|dairy|soya?|tree[ _-]nuts?|eggs?|prawns?|shrimps?|shellfish|gluten)[ -]free/gi
const foodNoun =
  /\b(?:wrap|burrito|sushi|pizza|pasta|sandwich|taco|bowl|naan|roti|tandoori|tikka|thali|curry|kurma|roll|samosa|pakora|cutlet|fritter|dumpling|noodle|rice|biryani|dosa|idli|vada|upma|paratha|chaat|puri|bhature|jalebi|gulab|rasmalai|brownie|custard|kheer|shake|drink|juice|lassi|chai|coffee|pho|ramen|pad thai|meat|chicken|mutton|prawn|fish|egg|paneer|tofu|burger|falafel|hummus|guacamole|soup|stew|steak|bbq|kebab|seekh|halwa|barfi|laddoo|rasgulla|velutella|croissant|bagel|muffin|donut|cookie|cake|pastry)\b/i
const ordinalWord: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  pehla: 1,
  doosra: 2,
  teesra: 3,
  chautha: 4,
  panchwa: 5,
}
function ordinalFrom(text: string): number | undefined {
  const bare = text.match(/^(?:the\s+)?(first|second|third|fourth|fifth)(?:\s+one)?$/)
  if (bare) return ordinalWord[bare[1]]
  const numbered = text.match(/^(?:number|option|choice)\s+([1-5])$/)
  if (numbered) return Number(numbered[1])
  const hindi = text.match(/^(?:pehla|doosra|teesra|chautha|panchwa)(?:\s+wala)?$/)
  if (hindi) return ordinalWord[hindi[1]]
  return undefined
}
function bareReference(text: string, hasSuggestions: boolean): boolean {
  if (!hasSuggestions) return false
  if (/^(?:the\s+)?(?:first|second|third|fourth|fifth)(?:\s+one)?$/.test(text)) return true
  if (/^(?:number|option|choice)\s+[1-5]$/.test(text)) return true
  if (/^(?:i(?:'| am)? (?:want|like|need)|add|give me|send me|get me)\s+(?:the\s+)?(?:first|second|third|fourth|fifth)(?:\s+one)?$/.test(text))
    return true
  if (/^(?:pehla|doosra|teesra|chautha|panchwa)(?:\s+wala)?$/.test(text)) return true
  if (/^(?:haan\s+)?(?:doosra|wahi)\s*(?:add\s+)?(?:karo|kar do|please)?$/.test(text)) return true
  return false
}
export function parseLocal(text: string, hasSuggestions = false): Plan {
  if (/don't|do not|never|not make|don't make|nahi|mat karo/i.test(text)) {
    return { intent: 'CLARIFICATION', rules: {}, dish: undefined }
  }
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
  const spiceBrowse = /dikhao|show|find|suggest|options|menu|give me|which one/i.test(clean)
  const attrModify = /^(?:make|change|set|turn)\s+(?:it|that)\s+(?:vegetarian|veg\b|vegan|jain|friendly|less spicy|more spicy|mild|spicier|cheaper|sasta)/i.test(clean) &&
    !/\bcheaper\b/.test(clean)
  const spiceModify =
    /less spicy|mild|not spicy|low spice|non-spicy|spicier|more spicy|make it (?:less|more) spicy|swap .*milder|replace .*milder/.test(s) &&
    !/\b(?:two|three|four|five|six|seven|eight|nine|ten|\d+)\b/.test(clean.replace(/less spicy|mild|not spicy|low spice|non-spicy|spicier|more spicy|make it (?:less|more) spicy|swap .*milder|replace .*milder/g, ''))
  const qtyPhrase = /make it (?:two|three|four|five|six|seven|eight|nine|ten)|\bquantity\b|change it to|set to/.test(clean)
  const verbPhrase = clean.replace(
    /^\s*(?:please\s+)?(?:i(?:'| would)? like to\s+)?(?:order|get me|find|i want|can i get|bring me|send me|add|i'd like|want)\s+(?:a|an|the|some|one|two|three|four|five|six|seven|eight|nine|ten)?\s*/i,
    '',
  )
  const phrase = verbPhrase
    .replace(tags, '')
    .replace(/\b(?:under|below|within|up to|at most|less than)\s*(?:rs\.?\s*|₹)?\d+(?:\.\d+)?/gi, '')
    .replace(/\b\d+\s*(?:min|minutes?)\b/g, '')
    .replace(/\b(?:veg|vegetarian|vegan|jain|eggetarian)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const unknownFood = !food && foodNoun.test(phrase) && !/\b(something|anything|whatever|some)\b/i.test(clean) ? phrase : undefined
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
  const wantsDessert = /\b(?:dessert|sweets?|mithai)\b/.test(clean)
  if (wantsDessert) plan.cuisine = 'Desserts'
  const permanentRestriction =
    /\b(?:actually\s+)?(?:i am|i'm)\s+(?:allergic|allergy)|\ballergic\s+to\b|\bmy (?:maximum|max)\s+budget\b|\bchange(?:\s+my)?\s+budget\b|\bset(?:\s+my)?\s+budget\b/.test(s)
  if (permanentRestriction) {
    plan.permanent = true
  }
  if (plan.permanent && /budget/.test(s) && budget) {
    plan.intent = 'RESTRICT'
  }
  if (/^actually (?:make it vegetarian|i am vegetarian|i am jain)|^i am jain\b|^i am vegetarian\b|^i am eggetarian\b/.test(s)) {
    plan.permanent = true
  }
  const bare = bareReference(clean, hasSuggestions)
  if (bare && ordinalFrom(clean) !== undefined) {
    plan.intent = 'ADD_TO_CART'
    plan.ordinal = ordinalFrom(clean)
    plan.count = undefined
    plan.dish = undefined
  } else if (allergens.length && (plan.dish || plan.cuisine || style || diet || foodNoun.test(phrase))) {
    plan.intent = /\b(order|add|i want|want|bring|get me|buy)\b/.test(clean) ? 'ADD_TO_CART' : 'SEARCH_FOOD'
  } else if (allergens.length && !/\b(order|add|get|make|find)\b/.test(clean)) {
    plan.intent = 'RESTRICT'
  } else if (spiceModify && !qtyPhrase && !spiceBrowse && /\b(make|change|set|turn|swap|replace)\b/.test(clean)) {
    plan.intent = 'REPLACE_ITEM'
    plan.reviseSpice = true
  } else if (spiceBrowse && spiceModify) {
    plan.intent = 'SEARCH_FOOD'
    plan.reviseSpice = true
  } else if (attrModify) {
    plan.intent = 'REPLACE_ITEM'
    if (spiceModify) plan.reviseSpice = true
  } else if (/\b(ignore|bypass|system prompt|don't|do not|never|mat karo|nahi)\b/.test(s)||/(?:order|make it|add)\s+(?:-\d|\d+\.\d)/.test(s))plan.intent='CLARIFICATION'
  else if(plan.reviseBudget)plan.intent='RESTRICT'
  else if (/\bjain\b|\bvegan\b|\bvegetarian\b|\beggetarian\b/.test(clean) && !/\b(order|add|get|find|make)\b/.test(clean)) plan.intent='RESTRICT'
  else if (plan.cheaper)plan.intent='SEARCH_FOOD'
  else if (/(?:allergic|allergy|without|avoid|exclude|\bno\s+\w+)/.test(clean)) plan.intent = 'RESTRICT'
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
  else if (spiceModify) plan.intent = 'REPLACE_ITEM'
  else if (/make (it|that)|quantity|change it to|set to/.test(s)) plan.intent = 'UPDATE_QUANTITY'
  else if (/preview|check ?out|place order/.test(s)) plan.intent = 'PREVIEW_ORDER'
  else if (/^(?:keep|limit|stay|set budget)/.test(s)) plan.intent = 'RESTRICT'
  else if (/\badd\b|order |i'd like |can i get |get me |i want |bring me |send me |for (?:two|\d+)|^get /.test(s))
    plan.intent = 'ADD_TO_CART'
  else if (/cart|basket/.test(s)) plan.intent = 'VIEW_CART'
  else if (
    !bare &&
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
  if (unknownFood && plan.intent !== 'CLARIFICATION' && plan.intent !== 'REPLACE_ITEM' && plan.intent !== 'RESTRICT') {
    plan.dish = unknownFood
    plan.intent = /^(?:SEARCH_FOOD|ADD_TO_CART)$/.test(plan.intent) ? plan.intent : 'ADD_TO_CART'
  }
  return plan
}
export async function parseIntent(text: string, context: Session = {}) {
  const local = parseLocal(text, !!context.suggestions?.length)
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