import { locked, json, type Tx } from '../config/db.js'
import { Fault,check } from '../utils/errors.js'
import { enforceBudget } from '../guardrails/budget.guard.js'
import { validateDish, dishInfo, context, type Context } from './rules.js'
import { quantity, type Rules } from '../types/input.js'
type Line = { dishId: string; quantity: number }
type Action =
  | { kind:'reorder';id:string }
  | { kind:'repair' }
  | { kind: 'clear' }
  | { kind: 'restrict' }
  | { kind: 'remove'; id: string }
  | { kind: 'add'; id: string; quantity: number; replace_cart?: boolean }
  | { kind: 'update'; id: string; quantity: number }
  | { kind: 'replace'; id: string; next: string; quantity?: number }
export async function quote(tx: Tx, c: Context, lines: Line[] = c.cart.items) {
  const rows = await tx.dish.findMany({
    where: { id: { in: lines.map((l) => l.dishId) } },
    include: { allergens: true, restaurant: true },
  })
  check(
    new Set(rows.map((d) => d.restaurantId)).size <= 1,
    'RESTAURANT_CHANGE_REQUIRED',
    'This is a different restaurant. Confirm replacement of the whole cart first.',
  )
  let total = 0,
    eta = 0
  const items = lines.map((line) => {
    const row = rows.find((d) => d.id === line.dishId)
    check(row, 'DISH_NOT_FOUND', 'Dish not found.', 404)
    const count = quantity.parse(line.quantity)
    const minutes = validateDish(c, row)
    eta = Math.max(eta, minutes)
    total += row.pricePaise * count
    return { ...dishInfo(row, minutes), quantity: count, line_total: (row.pricePaise * count) / 100 }
  })
  enforceBudget(total, c.budget, c.rules.budget)
  return {
    items,
    cart_version: c.cart.version,
    subtotal: total / 100,
    total: total / 100,
    extra_charges: 0,
    eta_minutes: eta,
    simulated: true,
    constraints: c.stored,limit:Math.min(c.budget??Infinity,c.rules.budget??Infinity)===Infinity?null:Math.min(c.budget??Infinity,c.rules.budget??Infinity),
  }
}
export const viewCart = (userId: string) => locked(userId, async (tx) => quote(tx, await context(tx, userId)))
export async function reset(tx: Tx, userId: string, cartId: string) {
  await tx.cartItem.deleteMany({ where: { cartId } })
  await tx.cart.update({ where: { userId }, data: { version: { increment: 1 }, constraints: {} } })
  await tx.orderConfirmation.updateMany({
    where: { userId, consumedAt: null },
    data: { consumedAt: new Date() },
  })
  await tx.budgetApproval.updateMany({
    where: { userId, consumedAt: null },
    data: { consumedAt: new Date() },
  })
}
async function review(tx:Tx,c:Context){
 const lines=await tx.cartItem.findMany({where:{cartId:c.cart.id},include:{dish:{include:{allergens:true,restaurant:true}}}})
 const affected=lines.flatMap(l=>{
  try{validateDish(c,l.dish);return []}catch(e){
   if(!(e instanceof Fault))throw e
   return [{dish_id:l.dishId,name:l.dish.name,reason:e.message}]
  }
 })
 return affected
}
export const cartStatus=(userId:string)=>locked(userId,async tx=>{
 const c=await context(tx,userId)
 try{return await quote(tx,c)}catch(e){
  if(!(e instanceof Fault))throw e
  const affected=await review(tx,c)
  const rows=await tx.cartItem.findMany({where:{cartId:c.cart.id},include:{dish:{include:{allergens:true,restaurant:true}}}})
  const items=rows.map(l=>({...dishInfo(l.dish,0),quantity:l.quantity,line_total:l.dish.pricePaise*l.quantity/100}))
  const total=items.reduce((s,l)=>s+l.line_total,0)
  return {
    cart_version:c.cart.version,
    items,
    total,
    subtotal:total,
    extra_charges:0,
    eta_minutes:0,
    simulated:true,
    issue:e.message,
    affected,
  }
 }
})
export const mutate = (userId: string, a: Action, rules: Rules = {},reviseSpice=false) =>
  locked(userId, async (tx) => {
    const c = await context(tx, userId, rules,false,reviseSpice)
    const cartId = c.cart.id
    const currentConstraints = JSON.stringify(c.cart.constraints ?? {})
    const nextConstraints = JSON.stringify(c.stored)
    const explicitRules = Object.keys(rules).length > 0 || reviseSpice
    const restrictionChanged = explicitRules && (currentConstraints !== nextConstraints)
    if (restrictionChanged) {
      await tx.cart.update({
        where: { id: cartId },
        data: { constraints: json(c.stored), version: { increment: 1 } },
      })
      await tx.orderConfirmation.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: new Date() },
      })
      await tx.budgetApproval.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: new Date() },
      })
    }
    if (a.kind === 'restrict') {
      const next = await context(tx, userId)
      try {
        return await quote(tx, next)
      } catch (e) {
        if (!(e instanceof Fault)) throw e
        const affected = await review(tx, next)
        const rows = await tx.cartItem.findMany({
          where: { cartId },
          include: { dish: { include: { allergens: true, restaurant: true } } },
        })
        const items = rows.map((l) => ({
          ...dishInfo(l.dish, 0),
          quantity: l.quantity,
          line_total: (l.dish.pricePaise * l.quantity) / 100,
        }))
        const total = items.reduce((sum, l) => sum + l.line_total, 0)
        return {
          cart_version: next.cart.version,
          items,
          total,
          subtotal: total,
          extra_charges: 0,
          eta_minutes: 0,
          simulated: true,
          issue: e.message,
          affected,
        }
      }
    }
    if (a.kind === 'clear') {
      await reset(tx, userId, cartId)
      return quote(tx, await context(tx, userId))
    }
    let lines: Line[] = c.cart.items.map(({ dishId, quantity }) => ({ dishId, quantity }))
    if(a.kind==='reorder'){
      check(!lines.length,'CART_NOT_EMPTY','Clear your current cart before reordering.')
      const order=await tx.order.findFirst({where:{id:a.id,userId},include:{items:true}})
      check(order,'ORDER_NOT_FOUND','Order not found.',404)
      lines=order.items.map(({dishId,quantity})=>({dishId,quantity}))
    }else if(a.kind==='repair'){
      const invalid=await review(tx,c)
      lines=lines.filter(l=>!invalid.some(x=>x.dish_id===l.dishId))
    }else if (a.kind === 'add') {
      if (a.replace_cart) lines = []
      const prior = lines.find((x) => x.dishId === a.id)
      if (prior) prior.quantity += a.quantity
      else lines.push({ dishId: a.id, quantity: a.quantity })
    } else {
      const index = c.cart.items.findIndex((x) => x.dishId === a.id || x.id === a.id)
      check(index >= 0, 'DISH_NOT_FOUND', 'This dish is not in your cart.', 404)
      if (a.kind === 'remove') lines.splice(index, 1)
      else if (a.kind === 'update') lines[index].quantity = a.quantity
      else {
        check(
          !lines.some((x, i) => i !== index && x.dishId === a.next),
          'DUPLICATE_ITEM',
          'Update the existing dish quantity instead.',
        )
        lines[index] = { dishId: a.next, quantity: a.quantity ?? lines[index].quantity }
      }
    }
    const proposal = await quote(tx, c, lines)
    // Apply the validated diff only. Keep insertion order and stable item IDs.
    await tx.cartItem.deleteMany({
      where: { cartId, ...(lines.length ? { dishId: { notIn: lines.map((l) => l.dishId) } } : {}) },
    })
    for (const item of lines) {
      const prev = c.cart.items.find((x) => x.dishId === item.dishId)
      if (!prev) await tx.cartItem.create({ data: { cartId, ...item } })
      else if (item.quantity !== prev.quantity)
        await tx.cartItem.update({ where: { id: prev.id }, data: { quantity: item.quantity } })
    }
    await tx.cart.update({
      where: { id: cartId },
      data: { constraints: json(c.stored), version: { increment: 1 } },
    })
    await tx.orderConfirmation.updateMany({
      where: { cartId, consumedAt: null },
      data: { consumedAt: new Date() },
    })
    const latestCart = await tx.cart.findUniqueOrThrow({
      where: { id: cartId },
      select: { version: true },
    })
    return { ...proposal, cart_version: latestCart.version }
  })
