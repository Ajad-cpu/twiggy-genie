import type { Tx } from '../config/db.js'
import {validateGroup} from '../services/group.js'
import { context } from '../services/rules.js'
import { quote } from '../services/cart.js'
import { check } from '../utils/errors.js'
import { owned } from './ownership.guard.js'
import { isDeepStrictEqual } from 'node:util'
import { json } from '../config/db.js'
export async function validateConfirmation(tx: Tx, userId: string, id: string) {
  check(id, 'CONFIRMATION_REQUIRED', 'Preview and confirm the order first.')
  const proof = owned(
    await tx.orderConfirmation.findUnique({ where: { id } }),
    userId,
    'CONFIRMATION_REQUIRED',
  )
  if (proof.consumedAt) {
    const existing = await tx.order.findUnique({ where: { confirmationId: id } })
    if (existing) check(false, 'CONFIRMATION_ALREADY_USED', 'This confirmation has already been used.', 409)
  }
  check(proof.expiresAt > new Date(), 'CONFIRMATION_EXPIRED', 'Preview the order again.')
  const group=proof.groupId?await validateGroup(tx,proof.groupId,userId):undefined
  check(!group||(proof.groupVersion===group.groupVersion&&isDeepStrictEqual(proof.participantVersions,group.participantVersions)),'CART_CHANGED','Group or participant settings changed. Preview again.',409)
  const c = group?.c??await context(tx, userId)
  check(
    c.cart.id === proof.cartId &&
      c.cart.version === proof.cartVersion &&
      c.p.version === proof.profileVersion,
    'CART_CHANGED',
    'Your cart or delivery profile changed. Preview again.',
    409,
  )
  const current = group?.current??await quote(tx, c)
  check(
    current.items.length &&
      Math.round(current.total * 100) === proof.totalPaise &&
      isDeepStrictEqual(proof.snapshot, json(current)) &&
      isDeepStrictEqual(proof.address, json(c.address)),
    'CART_CHANGED',
    'Menu, price or address changed. Preview again.',
    409,
  )
  check(!proof.consumedAt, 'CONFIRMATION_ALREADY_USED', 'This confirmation has already been used.', 409)
  return { proof, c, current }
}
