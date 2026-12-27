import {createHash} from 'node:crypto'
import '@fastify/jwt'
import type { FastifyRequest } from 'fastify'
import { db } from '../config/db.js'
import { check, Fault } from '../utils/errors.js'
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; sid: string }
    user: { sub: string; sid: string; scope?:string }
  }
}
export async function authenticate(req: FastifyRequest) {
  const value=req.headers.authorization?.match(/^Bearer (twg_[\w-]{43})$/i)?.[1]
  if(value&&req.routeOptions.url==='/mcp'){
    const credential=await db.mcpCredential.findFirst({where:{digest:createHash('sha256').update(value).digest('hex'),revokedAt:null,expiresAt:{gt:new Date()}}})
    check(credential,'UNAUTHORIZED','Invalid or expired MCP access.',401)
    req.user={sub:credential.userId,sid:credential.id,scope:credential.scope}
    return
  }
  try {
    await req.jwtVerify()
  } catch {
    throw new Fault('UNAUTHORIZED', 'A valid bearer token is required.', 401)
  }
  const { sub, sid } = req.user
  check(
    sub &&
      sid &&
      (await db.refreshToken.findFirst({
        where: { id: sid, userId: sub, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      })),
    'UNAUTHORIZED',
    'Session expired.',
    401,
  )
}
