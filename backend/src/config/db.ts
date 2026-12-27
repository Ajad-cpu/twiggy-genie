import './env.js'
import { PrismaClient, type Prisma } from '@prisma/client'
export const db = new PrismaClient()
export type Tx = Prisma.TransactionClient
// Serialize profile, address, cart, budget and checkout decisions per owner.
export const locked = <T>(userId: string, fn: (tx: Tx) => Promise<T>) =>
  db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "userId" FROM "UserProfile" WHERE "userId"=${userId} FOR UPDATE`
      return fn(tx)
    },
    { timeout: 15000, maxWait: 10000 },
  )
export const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value))
