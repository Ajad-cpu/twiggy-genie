import {groupTransaction,validateGroup} from './group.js'
import type {Tx} from '../config/db.js'
import { randomBytes } from 'node:crypto'
import { db, locked, json } from '../config/db.js'
import { env } from '../config/env.js'
import { check } from '../utils/errors.js'
import { owned } from '../guardrails/ownership.guard.js'
import { validateConfirmation } from '../guardrails/confirmation.guard.js'
import { context } from './rules.js'
import { quote, reset } from './cart.js'
import { transition } from '../simulator/lifecycle.js'
const secret = () => randomBytes(32).toString('base64url')
function transaction<T>(userId:string,groupId:string|null|undefined,fn:(tx:Tx)=>Promise<T>){
 return groupId?groupTransaction(groupId,fn):locked(userId,fn)
}
async function checkout<T>(userId:string,id:string,fn:(tx:Tx)=>Promise<T>){
 const proof=await db.orderConfirmation.findFirst({where:{id,userId},select:{groupId:true}})
 return transaction(userId,proof?.groupId,fn)
}
export const preview = (userId: string,groupId?:string) =>
  transaction(userId,groupId,async (tx) => {
    const group=groupId?await validateGroup(tx,groupId,userId):null
    const c = group?.c??await context(tx, userId)
    const result = group?.current??await quote(tx, c)
    check(result.items.length, 'EMPTY_CART', 'Add a dish to preview an order.')
    const challenge = result.total > env.HIGH_VALUE_ORDER_THRESHOLD ? secret() : null
    const expiresAt = new Date(Date.now() + env.CONFIRMATION_EXPIRY_MINUTES * 60000)
    const confirmation = await tx.orderConfirmation.create({
      data: {
        id: secret(),
        userId,
        cartId: c.cart.id,
        cartVersion: c.cart.version,
        profileVersion: c.p.version,
        groupId,groupVersion:group?.groupVersion,participantVersions:group?json(group.participantVersions):undefined,
        snapshot: json(result),
        address: json(c.address),
        totalPaise: Math.round(result.total * 100),
        expiresAt,
        challenge,
      },
    })
    return {
      ...result,
      confirmation_id: confirmation.id,
      expires_at: expiresAt.toISOString(),
      delivery: { label: c.address.label, city: c.address.city },
      high_value_required: !!challenge,
      challenge,
    }
  })
export const approveHigh = (userId: string, id: string, challenge: string) =>
  checkout(userId,id, async (tx) => {
    const { proof } = await validateConfirmation(tx, userId, id)
    check(
      proof.challenge && proof.challenge === challenge && !proof.approvedAt,
      'HIGH_VALUE_APPROVAL_REQUIRED',
      'Invalid or previously approved challenge.',
    )
    await tx.orderConfirmation.update({ where: { id }, data: { approvedAt: new Date() } })
    await tx.auditLog.create({ data: { userId, action: 'HIGH_VALUE_APPROVED', resource: proof.cartId } })
    return { approved: true }
  })
const include = {restaurant:{select:{name:true}}, items: true, events: { orderBy: { id: 'asc' as const } } }
type OrderDetails = Awaited<ReturnType<typeof load>>
const load = (id: string) => db.order.findUnique({ where: { id }, include })
export function orderInfo(o: NonNullable<OrderDetails>) {
  return {
    order_id: o.id,
    status: o.status,
    restaurant_id: o.restaurantId,restaurant_name:o.restaurant.name,
    total: o.totalPaise / 100,
    eta_minutes: o.etaMinutes,
    created_at: o.createdAt.toISOString(),
    simulated: true,
    items: o.items.map((i) => ({
      dish_id: i.dishId,
      name: i.name,
      quantity: i.quantity,
      price: i.pricePaise / 100,
    })),
    events: o.events.map((e) => ({ id: e.id, status: e.status, at: e.createdAt.toISOString() })),
  }
}
export const place = (userId: string, id: string) =>
  checkout(userId,id, async (tx) => {
    const { proof, c, current } = await validateConfirmation(tx, userId, id)
    check(
      current.total <= env.HIGH_VALUE_ORDER_THRESHOLD || (proof.challenge && proof.approvedAt),
      'HIGH_VALUE_APPROVAL_REQUIRED',
      'Approve the high-value challenge separately.',
    )
    const now = new Date()
    const claimed = await tx.orderConfirmation.updateMany({
      where: { id, userId, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    })
    check(claimed.count === 1, 'CONFIRMATION_EXPIRED', 'Preview the order again.', 409)
    const stepSeconds = env.DEMO_STEP_SECONDS || Math.ceil((current.eta_minutes * 60) / 4)
    const order = await tx.order.create({
      data: {
        userId,
        confirmationId: id,
        restaurantId: current.items[0].restaurant_id,
        totalPaise: proof.totalPaise,
        address: json(c.address),
        etaMinutes: current.eta_minutes,
        stepSeconds,
        nextTransitionAt: new Date(now.getTime() + stepSeconds * 1000),
        items: {
          create: current.items.map((i) => ({
            dishId: i.id,
            name: i.name,
            quantity: i.quantity,
            pricePaise: Math.round(i.price * 100),
            spiceLevel: i.spice_level,
          })),
        },
        events: { create: { status: 'PLACED' } },
      },
      include,
    })
    if(proof.groupId)await tx.groupOrder.update({where:{id:proof.groupId},data:{closedAt:now,inviteDigest:null,orderId:order.id,version:{increment:1}}})
    else await reset(tx, userId, c.cart.id)
    await tx.auditLog.create({ data: { userId, action: 'ORDER_PLACED', resource: order.id } })
    return orderInfo(order)
  })
export const track = async (userId: string, id: string) =>
  orderInfo(owned(await load(id), userId, 'ORDER_NOT_FOUND'))
export const history = async (userId: string) => ({
  orders: (
    await db.order.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50, include })
  ).map(orderInfo),
})
export async function cancel(userId: string, id: string) {
  const order = owned(await load(id), userId, 'ORDER_NOT_FOUND')
  check(
    ['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status) && (await transition(order, 'CANCELLED')),
    'CANCELLATION_NOT_ALLOWED',
    'Only orders before dispatch can be cancelled.',
    409,
  )
  return track(userId, id)
}
