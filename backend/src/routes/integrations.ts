import type { FastifyInstance } from 'fastify'
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { db } from '../config/db.js'
import { tools } from '../mcp/tools/index.js'
import { evaluationReport } from '../services/evaluation.js'
import { check } from '../utils/errors.js'
export async function integrations(app: FastifyInstance) {
  app.get('/api/evaluation', evaluationReport)
  app.get('/api/integrations', async (r) => ({
    canIssue: !!(await db.user.findFirst({
      where: { id: r.user.sub, demo: false, evaluation: false },
      select: { id: true },
    })),
    tools: Object.keys(tools),
    keys: await db.mcpCredential.findMany({
      where: { userId: r.user.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, label: true, scope: true, expiresAt: true },
    }),
  }))
  app.post(
    '/api/integrations',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (r, reply) => {
      const userId = r.user.sub
      const user = await db.user.findUniqueOrThrow({ where: { id: userId } })
      check(
        !user.demo && !user.evaluation,
        'REGISTRATION_REQUIRED',
        'Create a regular account to issue credentials.',
        403,
      )
      const data = z
        .strictObject({ label: z.string().trim().min(1).max(48), scope: z.enum(['read', 'order']) })
        .parse(r.body)
      const token = 'twg_' + randomBytes(32).toString('base64url')
      await db.mcpCredential.create({
        data: {
          ...data,
          userId,
          digest: createHash('sha256').update(token).digest('hex'),
          expiresAt: new Date(Date.now() + 30 * 86400000),
        },
      })
      reply.header('cache-control', 'no-store')
      return { token }
    },
  )
  app.delete('/api/integrations/:id', async (r) => {
    const { id } = z.object({ id: z.uuid() }).parse(r.params)
    const result = await db.mcpCredential.updateMany({
      where: { id, userId: r.user.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    check(result.count, 'NOT_FOUND', 'Credential not found.', 404)
    return { revoked: true }
  })
}
