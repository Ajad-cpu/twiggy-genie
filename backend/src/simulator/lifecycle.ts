import type { Order, OrderStatus } from '@prisma/client'
import { db } from '../config/db.js'
const next: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
}
export async function transition(order: Order, status: OrderStatus) {
  if (
    status === 'CANCELLED'
      ? !['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status)
      : next[order.status] !== status
  )
    return false
  return db.$transaction(async (tx) => {
    const nextTransitionAt = next[status]
      ? new Date(order.nextTransitionAt!.getTime() + order.stepSeconds * 1000)
      : null
    const changed = await tx.order.updateMany({
      where: {
        id: order.id,
        userId: order.userId,
        status: order.status,
        nextTransitionAt: order.nextTransitionAt,
      },
      data: { status, nextTransitionAt },
    })
    if (!changed.count) return false
    await tx.orderEvent.create({ data: { orderId: order.id, status } })
    return true
  })
}
export async function tick() {
  const due = await db.order.findMany({
    where: { nextTransitionAt: { lte: new Date() } },
    orderBy: { nextTransitionAt: 'asc' },
    take: 100,
  })
  for (const order of due) {
    const status = next[order.status]
    if (status) await transition(order, status)
  }
}
export function simulator(onError: () => void) {
  let active: Promise<void> | undefined
  const run = () => {
    if (!active)
      active = tick()
        .catch(onError)
        .finally(() => {
          active = undefined
        })
  }
  run()
  const timer = setInterval(run, 1000)
  return async () => {
    clearInterval(timer)
    await active
  }
}
