import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { z } from 'zod'
import { env } from './config/env.js'
import { db } from './config/db.js'
import { Fault } from './utils/errors.js'
import { authenticate } from './middleware/auth.js'
import { authRoutes, profiles } from './routes/auth.js'
import { groups } from './routes/groups.js'
import { integrations } from './routes/integrations.js'
import { chat } from './controllers/chat.js'
import { commerce } from './routes/commerce.js'
import { remoteMcp } from './mcp/transport.js'
import { simulator } from './simulator/lifecycle.js'
export async function buildApp({ simulate = true, logging = false } = {}) {
  const app = Fastify({
    logger: logging
      ? {
          level: 'info',
          redact: ['req.headers.authorization', 'req.headers.cookie', 'password', 'token', 'refresh_token'],
        }
      : false,
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    bodyLimit: 65536,
    forceCloseConnections: true,
  })
  await app.register(helmet)
  await app.register(cors, {
    origin: env.FRONTEND_URL,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })
  await app.register(jwt, { secret: env.JWT_SECRET, verify: { algorithms: ['HS256'] } })
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute', global: true })
  app.addHook('onResponse', async (req, reply) => {
    req.log.info(
      { route: req.routeOptions.url, method: req.method, status: reply.statusCode, ms: reply.elapsedTime },
      'Request',
    )
  })
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof Fault) return reply.code(err.status).send({ code: err.code, message: err.message })
    if (err instanceof z.ZodError)
      return reply
        .code(400)
        .send({
          code: 'INVALID_INPUT',
          message: 'Check fields ' + err.issues.map((i) => i.path.join('.')).join(', '),
        })
    const error = err as { code?: string; statusCode?: number }
    if (error.code === 'P2002')
      return reply.code(409).send({ code: 'CONFLICT', message: 'Resource already exists.' })
    if (error.statusCode === 429)
      return reply.code(429).send({ code: 'RATE_LIMITED', message: 'Too many requests.' })
    if (error.statusCode && error.statusCode < 500)
      return reply.code(error.statusCode).send({ code: 'INVALID_REQUEST', message: 'Invalid request.' })
    req.log.error({ route: req.routeOptions.url, code: error.code }, 'Request failed')
    return reply.code(500).send({ code: 'INTERNAL_ERROR', message: 'Request could not be completed.' })
  })
  app.get('/health', async () => ({ ok: true, simulated: true }))
  app.get('/ready', async (_, reply) => {
    try {
      await db.$queryRaw`SELECT 1`
      const [restaurants, dishes] = await Promise.all([db.restaurant.count(), db.dish.count()])
      if (restaurants === 0 || dishes === 0)
        return reply.code(503).send({ ready: false, catalogue: { restaurants, dishes } })
      return { ready: true, catalogue: { restaurants, dishes } }
    } catch {
      return reply.code(503).send({ ready: false })
    }
  })
  await app.register(authRoutes)
  await app.register(async (secured) => {
    secured.addHook('preHandler', authenticate)
    await secured.register(profiles)
    await secured.register(commerce)
    await secured.register(groups)
    await secured.register(integrations)
    await secured.register(chat)
    await secured.register(remoteMcp)
  })
  if (simulate) {
    const stop = simulator(() => app.log.error('Simulator tick failed'))
    app.addHook('onClose', stop)
  }
  return app
}
