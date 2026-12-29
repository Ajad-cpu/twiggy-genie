import type { FastifyRequest } from 'fastify'
import { env, isAllowedOrigin, origin } from '../config/env.js'
import { check } from '../utils/errors.js'
export function verifyOrigin(req: FastifyRequest) {
  const value = req.headers.origin
  if (!value) return
  const normalized = origin(value)
  check(
    Boolean(normalized) && (isAllowedOrigin(normalized) || localhostOrigin(normalized) || selfOrigin(req, normalized)),
    'FORBIDDEN',
    'Origin is not allowed.',
    403,
  )
}
function localhostOrigin(value: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(value)
}
function selfOrigin(req: FastifyRequest, value: string) {
  const host = req.headers.host
  if (!host) return false
  const proto = String(req.headers['x-forwarded-proto'] ?? (env.NODE_ENV === 'production' ? 'https' : 'http')).split(',')[0]
  return value === proto + '://' + host
}
