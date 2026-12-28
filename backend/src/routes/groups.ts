import { randomBytes, createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db } from '../config/db.js'
import { check } from '../utils/errors.js'
import { dishId, quantity } from '../types/input.js'
import { describeGroup, groupTransaction, loadGroup, validateGroup } from '../services/group.js'
import { catalogue } from '../services/catalogue.js'
import { context, combine } from '../services/rules.js'
import { allergens } from '../types/input.js'
import { preview } from '../services/orders.js'
const digest = (v: string) => createHash('sha256').update(v).digest('hex')
function invite() {
  const invitation = randomBytes(32).toString('base64url')
  return {
    invitation,
    record: { inviteDigest: digest(invitation), expiresAt: new Date(Date.now() + 3600000) },
  }
}
const key = z.object({ id: z.uuid() })
export async function groups(app: FastifyInstance) {
  app.get('/api/groups', async (r) =>
    db.groupOrder.findMany({
      where: { members: { some: { userId: r.user.sub } } },
      select: { id: true, createdAt: true, closedAt: true, owner: { select: { displayName: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
  )
  app.post('/api/groups', async (r) => {
    const { invitation, record } = invite()
    const userId = r.user.sub
    const g = await db.groupOrder.create({
      data: { ...record, ownerId: userId, members: { create: { userId } } },
    })
    return { id: g.id, invitation }
  })
  app.post('/api/groups/join', { config: { rateLimit: { max: 24, timeWindow: '1 minute' } } }, async (r) => {
    const inviteDigest = digest(
      z.strictObject({ invitation: z.string().length(43) }).parse(r.body).invitation,
    )
    const g = await db.groupOrder.findUnique({ where: { inviteDigest }, select: { id: true } })
    check(g, 'INVALID_INVITE', 'Invalid or replaced invitation.', 404)
    const userId = r.user.sub,
      id = g.id
    return groupTransaction(id, async (tx) => {
      const valid = await tx.groupOrder.findFirst({
        where: { id, inviteDigest, closedAt: null, expiresAt: { gt: new Date() } },
      })
      check(valid, 'EXPIRED_INVITE', 'Invitation expired or group closed.', 409)
      if (!(await tx.groupMember.findUnique({ where: { groupId_userId: { groupId: id, userId } } }))) {
        await tx.groupMember.create({ data: { groupId: id, userId } })
        await tx.groupOrder.update({ where: { id }, data: { version: { increment: 1 } } })
        await validateGroup(tx, id, userId, false)
      }
      return { id }
    })
  })
  app.get('/api/groups/:id', async (r) =>
    describeGroup(await loadGroup(db, key.parse(r.params).id, r.user.sub, false, false), r.user.sub),
  )
  // Group discovery uses the host delivery point and ignores personal cart limits.
  app.get('/api/groups/:id/menu', async (r) => {
    const g = await loadGroup(db, key.parse(r.params).id, r.user.sub)
    const { q, shared, page } = z
      .object({
        q: z.string().max(100).optional(),
        shared: z.enum(['true', 'false']),
        page: z.coerce.number().int().min(1).max(100),
      })
      .parse(r.query)
    const c = await context(db, g.ownerId, {}, true)
    const participants = await db.userProfile.findMany({
      where: { userId: { in: shared === 'true' ? g.members.map((m) => m.userId) : [r.user.sub] } },
      include: { allergens: true },
    })
    for (const p of participants)
      c.rules = combine(c.rules, { diet: p.diet, allergens: allergens.parse(p.allergens.map((a) => a.name)) })
    const restaurant = g.members.flatMap((m) => m.items)[0]?.dish.restaurantId
    const { dishes, total_dishes } = await catalogue(
      g.ownerId,
      { q, page, limit: 6 },
      restaurant,
      'dishes',
      c,
    )
    return { dishes, total_dishes, city: c.address.city }
  })
  app.post('/api/groups/:id/preview', (r) => preview(r.user.sub, key.parse(r.params).id))
  for (const action of ['invite', 'close', 'items'] as const)
    app.post('/api/groups/:id/' + action, async (r) => {
      const { id } = key.parse(r.params),
        userId = r.user.sub
      return groupTransaction(id, async (tx) => {
        await loadGroup(tx, id, userId, action !== 'items')
        if (action === 'invite') {
          const { invitation, record } = invite()
          await tx.groupOrder.update({ where: { id }, data: { ...record, version: { increment: 1 } } })
          return { invitation }
        }
        if (action === 'close') {
          await tx.groupOrder.update({
            where: { id },
            data: { version: { increment: 1 }, closedAt: new Date(), inviteDigest: null },
          })
          return { closed: true }
        }
        const data = z
          .strictObject({ dish_id: dishId, quantity, shared: z.boolean().default(false) })
          .parse(r.body)
        const unique = { groupId: id, userId, dishId: data.dish_id, shared: data.shared }
        const prior = await tx.groupItem.findUnique({ where: { groupId_userId_dishId_shared: unique } })
        quantity.parse(data.quantity + (prior?.quantity ?? 0))
        await tx.groupItem.upsert({
          where: { groupId_userId_dishId_shared: unique },
          create: { ...unique, quantity: data.quantity },
          update: { quantity: { increment: data.quantity } },
        })
        await validateGroup(tx, id, userId, false)
        await tx.groupOrder.update({ where: { id }, data: { version: { increment: 1 } } })
        return { updated: true }
      })
    })
  for (const method of ['PATCH', 'DELETE'] as const)
    app.route({
      method,
      url: '/api/groups/:id/items/:line',
      handler: async (r) => {
        const { id, line } = key.extend({ line: z.uuid() }).parse(r.params),
          userId = r.user.sub
        return groupTransaction(id, async (tx) => {
          await loadGroup(tx, id, userId)
          const where = { id: line, userId, groupId: id }
          const result =
            method === 'DELETE'
              ? await tx.groupItem.deleteMany({ where })
              : await tx.groupItem.updateMany({ where, data: z.strictObject({ quantity }).parse(r.body) })
          check(result.count, 'NOT_FOUND', 'Contribution not found.', 404)
          if (method === 'PATCH') await validateGroup(tx, id, userId, false)
          await tx.groupOrder.update({ where: { id }, data: { version: { increment: 1 } } })
          return { updated: true }
        })
      },
    })
}
