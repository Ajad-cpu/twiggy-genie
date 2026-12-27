import type { FastifyRequest } from 'fastify'
import { env } from '../config/env.js'
import { check } from '../utils/errors.js'
export function verifyOrigin(req: FastifyRequest) {
  const origin = req.headers.origin
  check(
    !origin || [env.FRONTEND_URL, new URL(env.MCP_BASE_URL).origin].includes(origin),
    'FORBIDDEN',
    'Origin is not allowed.',
    403,
  )
}
