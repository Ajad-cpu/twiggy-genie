import type { FastifyInstance } from 'fastify'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import argon2 from 'argon2'
import { z } from 'zod'
import { db, type Tx } from '../config/db.js'
import { env } from '../config/env.js'
import { createUser, profileFor, updateProfile, changeAddress } from '../services/profile.js'
import { profile, address, allergens } from '../types/input.js'
import { authenticate } from '../middleware/auth.js'
import { check } from '../utils/errors.js'
const demoEmail='demo@twiggy.example'
const login = z.strictObject({
  email: z
    .email()
    .max(254)
    .transform((x) => x.toLowerCase()),
  password: z.string().min(10).max(128),
})
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const limited = { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }
export async function authRoutes(app: FastifyInstance) {
  async function issue(userId: string, tx: Tx = db, evaluation = false) {
    const refresh_token = randomBytes(48).toString('base64url')
    const session = await tx.refreshToken.create({
      data: {
        userId,
        digest: hash(refresh_token),
        expiresAt: new Date(Date.now() + (evaluation ? 7200000 : 30 * 86400000)),
      },
    })
    return {
      token: app.jwt.sign({ sub: userId, sid: session.id }, { expiresIn: evaluation ? '2h' : '15m' }),
      refresh_token,
    }
  }
  async function demo(){
    check(env.ENABLE_DEMO_LOGIN,'DEMO_DISABLED','Demo access is disabled on this server.',403)
    const user=await createUser({displayName:'Twiggy Demo',city:'Bengaluru',diet:'veg',allergens:[],budget:500},randomUUID()+'@demo.invalid',undefined,true)
    return issue(user.id)
  }
  app.get('/api/config',async()=>({demo:env.ENABLE_DEMO_LOGIN,nimConfigured:Boolean(env.NVIDIA_API_KEY&&env.NVIDIA_MODEL)}))
  app.post('/api/auth/demo',limited,demo)
  app.post('/api/auth/signup', limited, async (req) => {
    const data = profile.partial().extend(login.shape).parse(req.body)
    check(data.email!==demoEmail,'RESERVED_EMAIL','Use Try Live Demo or choose another email.')
    const password = await argon2.hash(data.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    })
    const user = await createUser(
      {
        displayName:data.displayName,
        city: data.city ?? 'Bengaluru',
        diet: data.diet ?? 'veg',
        allergens: data.allergens ?? [],
        budget: data.budget,
      },
      data.email,
      password,
    )
    return issue(user.id)
  })
  app.post('/api/auth/login', limited, async (req) => {
    const data = login.parse(req.body)
    if(data.email===demoEmail){
      check(data.password==='TwiggyDemo@2026','UNAUTHORIZED','Check the demo password or use Try Live Demo.',401)
      return demo()
    }
    const user = await db.user.findUnique({ where: { email: data.email } })
    check(
      user?.passwordHash && (await argon2.verify(user.passwordHash, data.password)),
      'UNAUTHORIZED',
      'Invalid email or password.',
      401,
    )
    return issue(user.id)
  })
  app.post('/api/auth/refresh', limited, async (req) => {
    const data = z.strictObject({ refresh_token: z.string().min(20).max(200) }).parse(req.body)
    return db.$transaction(async (tx) => {
      const digest = hash(data.refresh_token)
      const result = await tx.refreshToken.updateMany({
        where: { digest, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { revokedAt: new Date() },
      })
      check(result.count === 1, 'UNAUTHORIZED', 'Refresh token expired or revoked.', 401)
      return issue((await tx.refreshToken.findUniqueOrThrow({ where: { digest } })).userId, tx)
    })
  })
  app.post('/api/auth/logout', { preHandler: authenticate }, async (req) => {
    await db.refreshToken.updateMany({
      where: { id: req.user.sid, userId: req.user.sub },
      data: { revokedAt: new Date() },
    })
    return { success: true }
  })
  if (env.ENABLE_EVAL_TOKEN)
    app.post(
      '/api/eval/token',
      { config: { rateLimit: { max: 100, timeWindow: '1 minute' } } },
      async (req) => {
        const user = await createUser(profile.parse(req.body), randomUUID() + '@evaluation.invalid')
        return { token: (await issue(user.id, db, true)).token }
      },
    )
}
export async function profiles(app: FastifyInstance) {
  app.get('/api/profile', (req) => profileFor(req.user.sub))
  app.patch('/api/profile', (req) =>
    updateProfile(
      req.user.sub,
      profile.partial().extend({ allergens: allergens.optional() }).parse(req.body),
    ),
  )
  const key = z.object({ id: z.uuid() })
  app.get('/api/addresses', (req) => db.address.findMany({ where: { userId: req.user.sub } }))
  app.post('/api/addresses', (req) => changeAddress(req.user.sub, null, address.parse(req.body)))
  app.patch('/api/addresses/:id', (req) =>
    changeAddress(req.user.sub, key.parse(req.params).id, address.partial().parse(req.body)),
  )
  app.delete('/api/addresses/:id', (req) => changeAddress(req.user.sub, key.parse(req.params).id, null))
}
