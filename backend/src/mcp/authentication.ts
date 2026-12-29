import type { FastifyRequest } from 'fastify'
import { env, isAllowedOrigin, origin } from '../config/env.js'
import { check } from '../utils/errors.js'
export function verifyOrigin(req: FastifyRequest) {
  const value = req.headers.origin
  if (!value) return
  const normalized = origin(value)
  const allowed = normalized
    ? isAllowedOrigin(normalized) && (env.NODE_ENV !== 'production' || !localhostOrigin(normalized))
    : false
  check(
    allowed,
    'FORBIDDEN',
    'Origin is not allowed.',
    403,
  )
}
function localhostOrigin(value: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(value)
}
