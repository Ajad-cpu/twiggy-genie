import type { FastifyBaseLogger } from 'fastify'
import type { Order, OrderStatus } from '@prisma/client'
import { db } from '../config/db.js'

const next: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
}
const terminal: OrderStatus[] = ['DELIVERED', 'CANCELLED']

export class TickError extends Error {
  constructor(
    public code: string,
    public category: string,
    public operation: string,
    public retryable: boolean,
    public databaseAvailable: boolean | null,
    public hint?: string,
  ) {
    super('Simulator tick operation failed')
  }
}

function classify(error: unknown, operation: string): TickError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : 'UNKNOWN'
  let category = 'DATABASE_ERROR'
  let retryable = true
  let databaseAvailable: boolean | null = null
  let hint: string | undefined
  if (code === 'P1001' || code === 'P1008' || code === 'P1017') {
    category = 'DATABASE_UNAVAILABLE'
    databaseAvailable = false
    hint = 'Check DATABASE_URL, Neon availability, SSL and connection limits.'
  } else if (code === 'P2021' || code === 'P2022') {
    category = 'SCHEMA_INCOMPLETE'
    databaseAvailable = true
    hint =
      'Database schema is not initialized or a column/index is missing. Run the safe db:init workflow (prisma migrate deploy plus idempotent seed); never run prisma migrate reset.'
  } else if (code === 'P2028') {
    category = 'QUERY_TIMEOUT'
    databaseAvailable = true
    hint = 'The database is slow or overloaded. Bounded retry will resume when it recovers.'
  } else if (code === 'P2002') {
    category = 'CONFLICT'
    retryable = false
  } else if (code === 'P2025') {
    category = 'NOT_FOUND'
    retryable = false
  }
  return new TickError(code, category, operation, retryable, databaseAvailable, hint)
}

export async function transition(order: Order, status: OrderStatus) {
  const allowed =
    status === 'CANCELLED'
      ? ['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status)
      : next[order.status] === status
  if (!allowed) return false
  return db.$transaction(
    async (tx) => {
      const nextTransitionAt = next[status]
        ? new Date(Date.now() + order.stepSeconds * 1000)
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
    },
    { timeout: 10000 },
  )
}

export async function tick() {
  const now = new Date()
  const staleBefore = new Date(now.getTime() - 60_000)
  const due = await db.order.findMany({
    where: {
      status: { notIn: terminal },
      OR: [
        { nextTransitionAt: { lte: now } },
        { nextTransitionAt: null, createdAt: { lt: staleBefore } },
      ],
    },
    orderBy: [{ nextTransitionAt: 'asc' }, { createdAt: 'asc' }],
    take: 200,
  })
  let advanced = 0
  for (const order of due) {
    const status = next[order.status]
    if (!status) continue
    try {
      if (await transition(order, status)) advanced += 1
    } catch (error) {
      throw classify(error, 'order.transition:' + order.status)
    }
  }
  return { advanced, due: due.length }
}

export function startSimulator(
  logger: FastifyBaseLogger,
  options: { intervalMs?: number; maxBackoffMs?: number } = {},
) {
  const intervalMs = options.intervalMs ?? 1000
  const maxBackoffMs = options.maxBackoffMs ?? 30_000
  let active: Promise<void> | undefined
  let failures = 0
  let nextAttemptAt = 0
  let lastKey = ''
  let lastLoggedAt = 0
  let stopped = false

  const backoff = () => Math.min(maxBackoffMs, 1000 * 2 ** Math.max(0, failures - 1))
  const logFailure = (error: unknown) => {
    const failure = classify(error, 'simulator.tick')
    const key = [failure.code, failure.category, failure.operation].join(':')
    const now = Date.now()
    if (failures === 1 || key !== lastKey || now - lastLoggedAt > 3_600_000) {
      logger.error(
        {
          code: failure.code,
          category: failure.category,
          operation: failure.operation,
          databaseAvailable: failure.databaseAvailable,
          retryable: failure.retryable,
          failures,
          retryInMs: backoff(),
          ...(failure.hint ? { hint: failure.hint } : {}),
        },
        'Simulator tick failed',
      )
      lastKey = key
      lastLoggedAt = now
    }
  }
  const run = async () => {
    if (active || stopped) return
    active = (async () => {
      try {
        const result = await tick()
        if (failures > 0)
          logger.info({ failures, advanced: result.advanced }, 'Simulator recovered; database connectivity restored')
        failures = 0
        nextAttemptAt = 0
        lastKey = ''
      } catch (error) {
        failures += 1
        nextAttemptAt = Date.now() + backoff()
        logFailure(error)
      } finally {
        active = undefined
      }
    })()
    await active
  }
  const timer = setInterval(() => {
    if (Date.now() >= nextAttemptAt) void run()
  }, 250)
  void run()
  return async () => {
    stopped = true
    clearInterval(timer)
    if (active)
      await Promise.race([
        active,
        new Promise((resolve) => setTimeout(resolve, 5_000)),
      ])
  }
}