import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
try {
  const r = await p.$queryRawUnsafe('SELECT 1 as ok')
  console.log('DB OK:', r[0].ok)
  const [rest, dish] = await Promise.all([p.restaurant.count(), p.dish.count()])
  console.log('Restaurants:', rest, 'Dishes:', dish)
} catch (e) {
  console.log('DB Error:', e.message)
} finally {
  await p.$disconnect()
}