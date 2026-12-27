import type { Tx } from '../config/db.js'
import {constraints} from '../types/input.js'
import { locked,json } from '../config/db.js'
import { check } from '../utils/errors.js'
export const paise = (amount: number) => Math.round(amount * 100)
export function enforceBudget(total: number, budget: number | null | undefined, explicit?: number) {
  check(
    !explicit || total <= paise(explicit),
    'BUDGET_EXCEEDED',
    'This exceeds the requested order limit. Reduce the cart or start a new cart.',
  )
  check(
    !budget || total <= paise(budget),
    'BUDGET_EXCEEDED',
    'Total ₹' +
      total / 100 +
      ' exceeds your profile budget. Explicitly approve a one-order increase before retrying.',
  )
}
export async function budgetFor(
  tx: Tx,
  userId: string,
  cartId: string,
  p: { budget: number | null; version: number },
) {
  const approval = await tx.budgetApproval.findFirst({
    where: { userId, cartId, profileVersion: p.version, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  })
  return approval ? approval.amountPaise / 100 : p.budget
}
export const approveBudget = (userId: string, amount: number, revise=false) =>
  locked(userId, async (tx) => {
    const p = await tx.userProfile.findUniqueOrThrow({ where: { userId } })
    const cart = await tx.cart.findUniqueOrThrow({ where: { userId } })
    check(
      revise||(p.budgetPaise && paise(amount) > p.budgetPaise),
      'INVALID_BUDGET',
      'Specify an amount above your saved budget.',
    )
    await tx.budgetApproval.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: new Date() },
    })
    if(p.budgetPaise&&paise(amount)>p.budgetPaise)await tx.budgetApproval.create({
      data: {
        cartId: cart.id,
        userId,
        amountPaise: paise(amount),
        profileVersion: p.version,
        expiresAt: new Date(Date.now() + 900000),
      },
    })
    await tx.cart.update({ where: { userId }, data: { constraints:revise?json({...constraints.parse(cart.constraints),budget:amount}):undefined,version: { increment: 1 } } })
    await tx.auditLog.create({ data: { userId, action: 'BUDGET_APPROVED', resource: cart.id } })
    return { approved_budget: amount }
  })
