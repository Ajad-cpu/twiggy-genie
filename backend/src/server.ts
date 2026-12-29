import { buildApp } from './app.js'
import { db } from './config/db.js'
import { env } from './config/env.js'

const app = await buildApp({ logging: true, simulate: !process.env.VERCEL })
let closed = false
const close = async () => {
  if (closed) return
  closed = true
  const force = setTimeout(() => process.exit(1), 10_000)
  force.unref?.()
  try {
    await app.close()
    await db.$disconnect()
  } catch (error) {
    app.log.error({ code: (error as { code?: string })?.code ?? 'SHUTDOWN_ERROR' }, 'Shutdown incomplete')
  } finally {
    clearTimeout(force)
  }
}
process.once('SIGTERM', close)
process.once('SIGINT', close)

try {
  await app.listen({ port: env.PORT, host: '0.0.0.0' })
} catch (error) {
  app.log.error({ code: (error as { code?: string })?.code ?? 'LISTEN_FAILED' }, 'Startup failed')
  await close()
  process.exitCode = 1
}

// Keep the process alive when Neon is temporarily unreachable. /ready and the
// simulator retry, so the service recovers instead of crash-looping.
void db.$connect().catch((error) => {
  const code = (error as { code?: string })?.code ?? 'DATABASE_ERROR'
  app.log.error(
    {
      code,
      category: code.startsWith('P10') ? 'DATABASE_UNAVAILABLE' : 'DATABASE_ERROR',
    },
    'Initial database connection failed; /ready will retry',
  )
})