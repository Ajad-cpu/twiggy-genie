import { buildApp } from './app.js'
import { db } from './config/db.js'
import { env } from './config/env.js'
const app = await buildApp({ logging: true })
const close = async () => {
  await app.close()
  await db.$disconnect()
}
process.once('SIGTERM', close)
process.once('SIGINT', close)
try {
  await db.$connect()
  await app.listen({ port: env.PORT, host: '0.0.0.0' })
} catch {
  app.log.error('Startup failed. Check PostgreSQL connectivity and port availability.')
  await close()
  process.exitCode = 1
}
