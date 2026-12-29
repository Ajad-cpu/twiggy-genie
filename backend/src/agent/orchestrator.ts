import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import type { FastifyInstance } from 'fastify'
import { db } from '../config/db.js'
import { allowed, type State, type Session, type Plan } from './conversation-state.js'
import { clarify } from './clarification.js'
import type { Emit } from './streaming.js'
import type { ToolName } from '../mcp/tools/index.js'
import { check, Fault } from '../utils/errors.js'
import { combine } from '../services/rules.js'
import type { catalogue } from '../services/catalogue.js'
import type { viewCart } from '../services/cart.js'
import type { history, preview, track } from '../services/orders.js'
import type { preferences } from './memory.js'
import { quantity, type Rules } from '../types/input.js'
import { normalize } from '../guardrails/allergen.guard.js'
type Cart = Awaited<ReturnType<typeof viewCart>>
type Results = Awaited<ReturnType<typeof catalogue>>
type Order = Awaited<ReturnType<typeof track>>
type ResponseMap = {
  get_profile: { budget: number | null; allergens: string[]; diet: string }
  search_restaurants: Results
  get_menu: Results
  get_preferences: Awaited<ReturnType<typeof preferences>>
  get_order_history: Awaited<ReturnType<typeof history>>
  place_order: Order
  track_order: Order
  cancel_order: Order
  preview_order: Awaited<ReturnType<typeof preview>>
}
type Result<T extends ToolName> = T extends keyof ResponseMap ? ResponseMap[T] : Cart
const describe = (d: Results['dishes'][number]) =>
  d.name + ' (' + d.dish_id + ') from ' + d.restaurant_name + ' at ₹' + d.price
const cartText = (cart: Cart) =>
  cart.items.map((d) => d.quantity + ' × ' + d.name + ' (' + d.dish_id + ') ₹' + d.line_total).join(', ') +
  ' · ₹' +
  cart.total +
  ' total · ' +
  cart.eta_minutes +
  ' min estimated'
const fits = (name: string, dish?: string) => !dish || name.toLowerCase().includes(dish.toLowerCase())
export class Orchestrator {
  state: State = 'UNDERSTANDING_INTENT'
  private calls = 0
  constructor(
    private app: FastifyInstance,
    private client: Client,
    private authorization: string,
    private conversationId: string,
    public session: Session,
    private prior: string,
    private emit: Emit,
  ) {}
  private async call<T extends ToolName>(name: T, args: Record<string, unknown> = {}): Promise<Result<T>> {
    check(
      (allowed[this.state] as readonly string[]).includes(name) && ++this.calls <= 12,
      'TOOL_DENIED',
      'Please start a new request.',
    )
    const title = name.replaceAll('_', ' ')
    const start = Date.now()
    this.emit('tool.started', { tool: name, label: 'Starting ' + title })
    let code: string | undefined
    try {
      const result = await this.client.callTool({ name, arguments: args }, undefined, { timeout: 9000 })
      const data = result.structuredContent as Record<string, unknown> | undefined
      if (result.isError || !data)
        throw new Fault(String(data?.code ?? 'TOOL_ERROR'), String(data?.message ?? 'Tool unavailable.'))
      this.emit('tool.completed', { tool: name,durationMs:Date.now()-start, label: 'Finished ' + title })
      if (this.state === 'UPDATING_CART') this.emit('cart.updated', data)
      return data as Result<T>
    } catch (e) {
      code = e instanceof Fault ? e.code : 'TOOL_ERROR'
      this.emit('tool.error', { tool: name, code,durationMs:Date.now()-start, label: 'Could not ' + title })
      throw e
    } finally {
      await db.toolExecution.create({
        data: {
          conversationId: this.conversationId,
          tool: name,
          success: !code,
          code,
          durationMs: Date.now() - start,
        },
      })
    }
  }
  private ask(s: string) {
    this.state = 'NEEDS_CLARIFICATION'
    return s
  }
  private async updateProfile(data: Record<string, unknown>) {
    const result = await this.app.inject({
      method: 'PATCH',
      url: '/api/profile',
      headers: { authorization: this.authorization, 'content-type': 'application/json' },
      payload: data,
    })
    if (result.statusCode !== 200) {
      const body = result.json() as { code?: string; message?: string }
      throw new Fault(body.code ?? 'PROFILE_UPDATE_FAILED', body.message ?? 'Could not update your profile.')
    }
  }
  private async show() {
    this.state = 'PREVIEW_READY'
    const cart = await this.call('preview_order')
    this.session.pending = {
      confirmation_id: cart.confirmation_id,
      challenge: cart.challenge,
      total: cart.total,
      version: cart.cart_version,expires_at:cart.expires_at,
    }
    this.state = cart.high_value_required ? 'HIGH_VALUE_APPROVAL' : 'WAITING_FOR_CONFIRMATION'
    this.emit('confirmation.required', {
      total: cart.total,
      version: cart.cart_version,
      high_value: cart.high_value_required,
      expires_at: cart.expires_at,
      items: cart.items,eta_minutes:cart.eta_minutes,delivery:cart.delivery,extra_charges:cart.extra_charges,
    })
    return (
      'Simulated order for ' +
      cart.delivery.label +
      ', ' +
      cart.delivery.city +
      '\n' +
      cartText(cart) +
      '. Extra charges ₹0.\n' +
      (cart.high_value_required
        ? 'For the separate high-value approval, reply “approve high value ' + cart.total + '”.'
        : 'Reply “confirm order” to place this order.')
    )
  }
  // User-only REST actions are entered from exact approval phrases, never model output.
  private async approval(path: string, payload: Record<string, unknown>) {
    const result = await this.app.inject({
      method: 'POST',
      url: '/api/orders/' + path,
      headers: { authorization: this.authorization },
      payload: { ...payload, approve: true },
    })
    if (result.statusCode !== 200) throw new Fault(result.json().code, result.json().message)
  }
  private async chooseDish(
    dishes: Results['dishes'],
    amount: number,
    rules: Rules,
    plan?: Plan,
  ): Promise<Results['dishes'][number] | undefined> {
    const profile = amount > 1 || rules.budget ? await this.call('get_profile') : undefined
    const limit = Math.min(rules.budget ?? Infinity, profile?.budget ?? Infinity)
    const fits = dishes.filter(
      (d) =>
        d.price * amount <= limit &&
        (rules.max_spice === undefined || d.spice_level <= rules.max_spice) &&
        (rules.min_spice === undefined || d.spice_level >= rules.min_spice),
    )
    if (!fits.length) return undefined
    const q = (plan?.dish ?? '').toLowerCase()
    const score = (d: Results['dishes'][number]) => {
      const name = d.name.toLowerCase()
      let s = 0
      if (name === q) s += 1000
      else if (name.startsWith(q)) s += 500
      else if (name.includes(q)) s += 200
      if (/combo|special|large|extra/i.test(name)) s -= 100
      if (/regular/i.test(name)) s += 20
      s -= d.price * amount
      s += d.rating * 2
      return s
    }
    return fits.reduce((best, d) => (score(d) > score(best) ? d : best))
  }
  private budgetShortfall(amount: number, rules: Rules) {
    return this.ask(
      `Nothing fits ₹${rules.budget ?? 'your budget'} for ${amount} item${amount === 1 ? '' : 's'}. Would you like a smaller quantity, or approve a one-order budget increase?`,
    )
  }
  private async alternatives(plan?: Plan) {
    this.state = 'SEARCHING'
    const related = plan?.dish?.match(/paneer|chicken|rice|prawn|biryani/i)?.[0]
    let data = await this.call('search_restaurants', {
      ...this.session.constraints,
      dish_name: related,
      limit: 3,
    })
    if (related && !data.dishes.length)
      data = await this.call('search_restaurants', { ...this.session.constraints, limit: 3 })
    this.session.suggestions = data.dishes.map((d) => d.id)
    const top = data.dishes[0]
    this.session.suggestionCount=plan?.count??1
    this.emit('recommendations',{dishes:data.dishes.slice(0,3),count:this.session.suggestionCount})
    if (!top) return this.ask('No match meets all your current limits. Which other dish should I look for?')
    const amount = plan?.count ?? 1
    const total = amount * top.price
    let note = ''
    if (amount > 1) {
      this.state = 'UNDERSTANDING_INTENT'
      const profile = await this.call('get_profile')
      note = ' ' + amount + ' would cost ₹' + total + '.'
      if (profile.budget && total > profile.budget)
        note += ' This exceeds your saved ₹' + profile.budget + ' limit and requires a one-order increase.'
    }
    return this.ask(
      'No safe exact match is available.' + note + ' Would you like ' + describe(top) + ' instead?',
    )
  }
  async run(text: string, plan: Plan): Promise<string> {
    if(this.prior==='NEEDS_CLARIFICATION'){
      const pending=this.session.clarifyAction
      if(pending==='CANCEL_ORDER'&&/^[0-9a-f-]{36}$/i.test(text))plan.intent=pending
      if(pending==='UPDATE_QUANTITY'&&plan.count&&/^\w+[.!]?$/.test(text))plan.intent=pending
      if(pending&&pending!=='CANCEL_ORDER'&&(plan.dish||plan.dishId)&&plan.intent==='SEARCH_FOOD'){
       plan.intent=pending
       plan.count??=this.session.clarifyCount
      }
    }
    delete this.session.clarifyAction
    delete this.session.clarifyCount
    const { intent, count } = plan
    const previous = this.session.pending
    const switchTo = this.session.replacement
    delete this.session.pending
    delete this.session.replacement
    if (intent === 'APPROVE_BUDGET') {
      const revise=this.session.pendingBudget===plan.amount&&this.prior==='NEEDS_CLARIFICATION'
      await this.approval('approve-budget', { amount: plan.amount,revise_limit:revise })
      if(revise)this.session.constraints={...this.session.constraints,budget:plan.amount}
      delete this.session.pendingBudget
      return this.ask('Your one-order allowance is now ₹' + plan.amount + '. Which item should I retry?')
    }
    delete this.session.pendingBudget
    if (intent === 'APPROVE_HIGH') {
      if (this.prior !== 'HIGH_VALUE_APPROVAL' || !previous?.challenge || plan.amount !== previous.total)
        return this.ask('Please preview the cart again to verify its total.')
      await this.approval('approve-high-value', {
        confirmation_id: previous.confirmation_id,
        challenge: previous.challenge,
      })
      this.session.pending = previous
      this.state = 'WAITING_FOR_CONFIRMATION'
      this.emit('confirmation.required', {
        total: previous.total,
        version: previous.version,expires_at:previous.expires_at,
        high_value: false,
      })
      return (
        'High-value approval recorded for ₹' +
        previous.total +
        '. Reply “confirm order” to place the simulated order.'
      )
    }
    if (intent === 'CONFIRM_ORDER') {
      if (!previous || this.prior !== 'WAITING_FOR_CONFIRMATION')
        return this.ask('Please preview the cart first. Would you like to review it?')
      this.state = 'PLACING_ORDER'
      const order = await this.call('place_order', { confirmation_id: previous.confirmation_id })
      this.emit('order.placed', order)
      this.state = 'COMPLETED'
      // A committed order stays successful even if the follow-up read is interrupted.
      const cart = await this.call('view_cart').catch(() => undefined)
      if (cart) this.emit('cart.updated', cart)
      this.session = {}
      return 'Simulated order ' + order.order_id + ' placed for ₹' + order.total + '.'
    }
    if (intent === 'CLARIFICATION') return this.ask(clarify(text))
    if (intent === 'ORDER_HISTORY' || intent === 'TRACK_ORDER' || intent === 'CANCEL_ORDER') {
      this.state = 'TRACKING_ORDER'
      const { orders } = await this.call('get_order_history')
      if (!orders.length) return this.ask('You have no orders yet. What would you like to try?')
      if (intent === 'ORDER_HISTORY')
        return orders.map((o) => o.order_id + ' · ' + o.status + ' · ₹' + o.total).join('\n')
      const id = text.match(/[0-9a-f]{8}-[0-9a-f-]{27,}/i)?.[0]
      if (intent === 'CANCEL_ORDER' && !id && !/latest|last|recent/i.test(text) && orders.length > 1){
        this.session.clarifyAction='CANCEL_ORDER'
        return this.ask('Which order ID should I cancel? '+orders.slice(0,3).map(o=>o.order_id).join(', '))
      }
      const order = await this.call(intent === 'CANCEL_ORDER' ? 'cancel_order' : 'track_order', {
        order_id: id ?? orders[0].order_id,
      })
      this.emit('order.status.changed', order)
      return 'Order ' + order.order_id + ' is ' + order.status.replaceAll('_', ' ').toLowerCase() + '.'
    }
    if (intent === 'CLEAR_CART') {
      this.state = 'UPDATING_CART'
      await this.call('clear_cart')
      this.session = {}
      return 'Cart cleared.'
    }
    if (intent === 'VIEW_CART') {
      const cart = await this.call('view_cart')
      return cart.items.length ? cartText(cart) : 'Your cart is empty.'
    }
    if (count !== undefined && !quantity.safeParse(count).success)
      return this.ask('How many would you like, from 1 to 99?')
    const priorRules={...this.session.constraints}
    if(plan.reviseBudget&&plan.rules.budget){
      const cart=await this.call('view_cart')
      const saved=await this.call('get_profile')
      const limit=Math.min(priorRules.budget??Infinity,cart.constraints.budget??Infinity,saved.budget??Infinity)
      if(plan.rules.budget>limit){
       this.session.pendingBudget=plan.rules.budget
       return this.ask('Raise this order’s limit from ₹'+limit+' to ₹'+plan.rules.budget+'? Reply “approve budget '+plan.rules.budget+'” to allow that increase once.')
      }
    }
    if(plan.reviseSpice){delete priorRules.min_spice;delete priorRules.max_spice}
    const rules = combine(priorRules, plan.rules)
    this.session.constraints = rules
    const restricted = !!(
      rules.budget ||
      rules.max_eta ||
      rules.max_spice !== undefined ||
      rules.min_spice ||
      rules.allergens?.length ||
      rules.diet !== 'NONVEG'
    )
    if(plan.cheaper){
     const cart=await this.call('view_cart')
     this.state='SEARCHING'
     const active=cart.items.find(i=>i.id===this.session.active)??cart.items.at(-1)
     const base=active??(this.session.suggestions?.[0]?(await this.call('search_restaurants',{dish_id:this.session.suggestions[0]})).dishes[0]:null)
     if(!base)return this.ask('Which dish should I compare?')
     const matches=await this.call('search_restaurants',{...rules,cuisine:base.cuisine,max_price:base.price-0.01,limit:3})
     if(!matches.dishes.length)return this.ask('Nothing cheaper fits in that cuisine. Try another cuisine?')
     this.session.suggestions=matches.dishes.map(d=>d.id)
     this.session.suggestionCount=1
     this.state='RECOMMENDING'
     this.emit('recommendations',{dishes:matches.dishes})
     return matches.dishes.map(describe).join('\n')+'\nWhich one would you like?'
    }
    if (restricted && !(plan.reviseSpice&&intent==='SEARCH_FOOD') && (intent === 'SEARCH_FOOD' || intent === 'PREVIEW_ORDER')) {
      this.state = 'UPDATING_CART'
      await this.call('constrain_cart', rules)
    }
    if (intent === 'PREVIEW_ORDER') return this.show()
    if (intent === 'RESTRICT') {
      this.state = 'UPDATING_CART'
      if (plan.permanent) {
        if (rules.allergens?.length) {
          await this.updateProfile({
            allergens: [...new Set(rules.allergens.map(normalize))],
          })
        }
        if (rules.budget !== undefined) {
          await this.updateProfile({ budget: rules.budget })
        }
        if (rules.diet && rules.diet !== 'NONVEG') {
          await this.updateProfile({ diet: rules.diet.toLowerCase() })
        }
      }
      const current = await this.call('constrain_cart', rules)
      if (/remove|delete|anything containing|anything with/.test(text) && /\bdairy|peanut|soy|egg|gluten|shellfish|tree[_ -]?nut/.test(text)) {
        const repaired = await this.call('repair_cart')
        this.session.active = repaired.items.at(-1)?.id
        return repaired.items.length
          ? this.show()
          : this.ask('I removed the conflicting items and kept your new limits. Which safe dish would you like instead?')
      }
      return current.items.length
        ? this.show()
        : this.ask('I’ll keep those limits for this order. Which dish would you like?')
    }
    if (intent === 'UPDATE_QUANTITY' || intent === 'REMOVE_ITEM' || intent === 'REPLACE_ITEM') {
      const cart = await this.call('view_cart')
      const name = intent === 'REPLACE_ITEM' ? plan.from : plan.dish
      const target = plan.ordinal
        ? cart.items[plan.ordinal - 1]
        : cart.items.find((x) =>
            plan.dishId ? x.id === plan.dishId : name ? fits(x.name, name) : x.id === this.session.active,
          )
if (intent === 'REPLACE_ITEM' && !plan.dish && !plan.ordinal && cart.items.length > 1) {
      this.session.clarifyAction = 'REPLACE_ITEM'
      return this.ask('Which dish should I change? ' + cart.items.map((d, i) => `${i + 1}) ${d.name}`).join(', '))
    }
    if (!target){
       if(intent!=='REPLACE_ITEM'){this.session.clarifyAction=intent;this.session.clarifyCount=count}
       return this.ask('Which dish in your cart do you mean?')
    }
      this.state = 'UPDATING_CART'
      if (intent === 'REMOVE_ITEM') {
        const result = await this.call('remove_cart_item', { dish_id: target.id })
        this.session.active = result.items.at(-1)?.id
        return result.items.length ? this.show() : 'Removed ' + target.name + '. Your cart is empty.'
      }
      if (intent === 'UPDATE_QUANTITY') {
        if (!count){this.session.clarifyAction='UPDATE_QUANTITY';this.session.active=target.id;return this.ask('How many would you like?')}
        await this.call('update_cart_item', { dish_id: target.id, quantity: count, ...rules })
        this.session.active = target.id
        return this.show()
      }
      this.state = 'SEARCHING'
      const menu = await this.call('get_menu', {
        restaurant_id: target.restaurant_id,revise_spice:plan.reviseSpice,
        dish_name: plan.dish,
        ...rules,
      })
      const moreSpice = /more spicy|spicier|make it hotter|increase.*spice/i.test(text)
      const lessSpice = /less spicy|mild|not spicy|low spice|non-spicy|swap .*milder|replace .*milder/i.test(text)
      const next = menu.dishes.find(
        (d) =>
          !cart.items.some((x) => x.id === d.id) &&
          !(lessSpice && d.spice_level >= target.spice_level) &&
          !(moreSpice && d.spice_level <= target.spice_level),
      )
      if (!next) return this.ask('No matching swap at this restaurant. Which dish should I try instead?')
      this.state = 'UPDATING_CART'
      await this.call('replace_cart_item', { dish_id: target.id, new_dish_id: next.id,revise_spice:plan.reviseSpice, ...rules })
      this.session.active = next.id
      return this.show()
    }
    this.state = 'SEARCHING'
    let dish = plan.dishId
    let amount = count ?? 1
    if (intent === 'SWITCH') {
      if (!switchTo || this.prior !== 'NEEDS_CLARIFICATION')
        return this.ask('Which restaurant should I search?')
      dish = switchTo.dish_id
      amount = switchTo.quantity
    } else if (intent === 'USUAL') {
      const memory = await this.call('get_preferences')
      dish = memory.dishes[0]?.value
      if (!dish) return this.ask('There are no completed favourites yet. Which cuisine do you like?')
    } else if (
      !dish &&
      intent === 'ADD_TO_CART' &&
      plan.ordinal &&
      this.session.suggestions?.length
    ) {
      dish = this.session.suggestions[(plan.ordinal ?? 1) - 1]
      amount = count ?? this.session.suggestionCount ?? 1
      if (!dish) return this.ask('Which option would you like? Please choose a valid recommendation number.')
    } else if (
      !dish &&
      intent === 'ADD_TO_CART' &&
      !plan.dish &&
      !plan.cuisine &&
      !plan.restaurant &&
      /\b(it|that|first|second|third)\b(?!\s+arriv)/i.test(text)
    ) {
      dish = this.session.suggestions?.[(plan.ordinal ?? 1) - 1]
      amount=count??this.session.suggestionCount??1
      if (!dish) return this.ask('Which dish should I add?')
    }
    if (intent === 'ADD_TO_CART' && plan.dish && !plan.dishId) {
      this.state = 'SEARCHING'
      const found = await this.call('search_restaurants', {
        dish_name: plan.dish,
        restaurant_name: plan.restaurant,
        cuisine: plan.cuisine,
        ...rules,
        limit: 10,
      })
      const pick = await this.chooseDish(found.dishes, amount, rules, plan)
      if (!pick) {
        if (found.dishes.length) return this.budgetShortfall(amount, rules)
        return this.alternatives(plan)
      }
      dish = pick.id
    }
    if (intent === 'SEARCH_FOOD' && dish) {
      const menu = await this.call('search_restaurants', { dish_id: dish, ...rules })
      const match = menu.dishes.find((d) => d.id === dish)
      if (!match) return this.alternatives(plan)
      this.state = 'RECOMMENDING'
      this.session.suggestions = [match.id]
      this.session.suggestionCount=1
      this.emit('recommendations',{dishes:[match]})
      return describe(match) + '. Would you like to add it?'
    }
    if (!dish) {
      if (
        !plan.dish &&
        !plan.cuisine &&
        !plan.restaurant &&
        !rules.budget &&
        !rules.max_eta &&
        !rules.min_spice &&
        !rules.max_spice &&
        rules.diet === 'NONVEG' &&
        !rules.allergens?.length &&
        !/something|anything|whatever/i.test(text)
      ){
        if(intent==='ADD_TO_CART'){this.session.clarifyAction=intent;this.session.clarifyCount=count}
        return this.ask(clarify(text))
      }
      const matches = await this.call('search_restaurants', {
        ...rules,
        dish_name: plan.dish,revise_spice:plan.reviseSpice,
        cuisine: plan.cuisine,
        restaurant_name: plan.restaurant,
        limit: 5,
      })
      if (!matches.dishes.length) return this.alternatives(plan)
      this.session.suggestions = matches.dishes.map((d) => d.id)
      if (intent === 'SEARCH_FOOD') {
        this.state = 'RECOMMENDING'
        this.session.suggestionCount=count??1
        this.emit('recommendations',{dishes:matches.dishes.slice(0,3),count:this.session.suggestionCount})
        if(plan.reviseSpice){
          this.state='SEARCHING';const existing=await this.call('view_cart');this.state='RECOMMENDING'
          if(!existing.items.length){this.state='UPDATING_CART'; await this.call('constrain_cart',{...rules,revise_spice:true});this.state='RECOMMENDING'}
        }
        return matches.dishes.slice(0, 3).map(describe).join('\n') + '\nWhich one should I add?'
      }
      dish = matches.dishes[0].id
    }
    this.state = 'UPDATING_CART'
    try {
      await this.call('add_to_cart', {
        dish_id: dish,
        quantity: amount,
        replace_cart: intent === 'SWITCH',
        ...rules,
      })
    } catch (e) {
      if (e instanceof Fault && e.code === 'RESTAURANT_CHANGE_REQUIRED') {
        this.session.replacement = {
          dish_id: dish,
          quantity: amount,
          target: plan.from,
          preference: plan.dish,
          spice_direction: plan.reviseSpice ? (/less spicy|mild|not spicy|low spice/.test(text) ? 'less' : 'more') : undefined,
        }
        return this.ask(
          'This would remove all items from the other restaurant. Reply “replace my cart” to proceed.',
        )
      }
      if (
        e instanceof Fault &&
        ['DIET_VIOLATION', 'ALLERGEN_DETECTED', 'RESTAURANT_CLOSED', 'CITY_MISMATCH'].includes(e.code)
      )
        return e.message + ' ' + (await this.alternatives())
      throw e
    }
    this.session.active = dish
    return this.show()
  }
}
