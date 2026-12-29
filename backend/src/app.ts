import Fastify, { type FastifyReply } from 'fastify'
import jwt from '@fastify/jwt'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { z } from 'zod'
import { env, allowedOrigins } from './config/env.js'
import { db } from './config/db.js'
import { Fault } from './utils/errors.js'
import { authenticate } from './middleware/auth.js'
import { authRoutes, profiles } from './routes/auth.js'
import { groups } from './routes/groups.js'
import { integrations } from './routes/integrations.js'
import { chat } from './controllers/chat.js'
import { commerce } from './routes/commerce.js'
import { remoteMcp } from './mcp/transport.js'
import { startSimulator } from './simulator/lifecycle.js'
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
  const allowOrigin = async (originHeader: string | undefined) =>
    !originHeader || allowedOrigins.has(originHeader)
  await app.register(cors, {
    origin: allowOrigin,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept',
      'Last-Event-ID',
      'MCP-Protocol-Version',
      'Mcp-Session-Id',
    ],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
    credentials: false,
  })
  app.addHook('onSend', async (req, reply, payload) => {
    const origin = req.headers.origin
    if (origin && allowedOrigins.has(origin) && !reply.getHeader('access-control-allow-origin'))
      reply.header('access-control-allow-origin', origin)
    return payload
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
  const health = async () => ({ ok: true, simulated: true })
  app.get('/health', health)
  app.get('/api/health', health)
  const counts = async () => {
    const [restaurants, dishes] = await Promise.all([db.restaurant.count(), db.dish.count()])
    await Promise.all([
      db.user.count(),
      db.cart.count(),
      db.order.count(),
      db.orderConfirmation.count(),
      db.conversation.count(),
    ])
    return { restaurants, dishes }
  }
  const bounded = <T,>(value: Promise<T>, timeoutMs: number) =>
    Promise.race([
      value,
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(Object.assign(new Error('READY_TIMEOUT'), { code: 'P2028' })),
          timeoutMs,
        )
        timer.unref?.()
      }),
    ])
  const ready = async (_: unknown, reply: FastifyReply) => {
    try {
      const { restaurants, dishes } = await bounded(counts(), 4000)
      if (restaurants < 120 || dishes < 3000)
        return reply.code(503).send({
          ready: false,
          issue: 'CATALOGUE_INCOMPLETE',
          catalogue: { restaurants, dishes },
        })
      return reply.send({
        ready: true,
        catalogue: { restaurants, dishes },
      })
    } catch (error) {
      const code = (error as { code?: string })?.code ?? 'DATABASE_UNAVAILABLE'
      const category =
        code === 'P2021' || code === 'P2022'
          ? 'SCHEMA_INCOMPLETE'
          : code === 'P2028'
            ? 'TIMEOUT'
            : code.startsWith('P10')
              ? 'DATABASE_UNAVAILABLE'
              : 'DATABASE_ERROR'
      return reply.code(503).send({ ready: false, issue: code, category })
    }
  }
  app.get('/ready', ready)
  app.get('/api/ready', ready)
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
    const stop = startSimulator(app.log)
    app.addHook('onClose', stop)
  }
  return app
}
