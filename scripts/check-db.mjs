import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
try {
  await p.$queryRawUnsafe('SELECT 1')
  const [
    restaurants,
    dishes,
    cities,
    allergenLinks,
    r001,
    d0010,
  ] = await Promise.all([
    p.restaurant.count(),
    p.dish.count(),
    p.restaurant.groupBy({ by: ['city'], _count: { _all: true } }),
    p.dishAllergen.count(),
    p.restaurant.findUnique({ where: { id: 'R001' }, select: { id: true } }),
    p.dish.findUnique({ where: { id: 'D0010' }, select: { id: true } }),
  ])
  const requiredTables = await p.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `
  const tableNames = new Set(requiredTables.map((row) => row.table_name))
  const required = ['Restaurant', 'Dish', 'DishAllergen', 'User', 'Cart', 'Order']
  const missingTables = required.filter((name) => !tableNames.has(name))
  const migrationRows = tableNames.has('_prisma_migrations')
    ? await p.$queryRawUnsafe('SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"')
    : []
  const failedMigrations = migrationRows.filter((row) => row.rolled_back_at || (!row.finished_at))
  const ok =
    missingTables.length === 0 &&
    failedMigrations.length === 0 &&
    restaurants === 120 &&
    dishes === 3000 &&
    cities.length === 6 &&
    allergenLinks > 0 &&
    !!r001 &&
    !!d0010
  console.log('Database connectivity: OK')
  console.log('Required tables:', missingTables.length ? 'missing ' + missingTables.join(', ') : 'present')
  console.log('Restaurants:', restaurants)
  console.log('Dishes:', dishes)
  console.log('Cities:', cities.length)
  console.log('Dish allergen relationships:', allergenLinks)
  console.log('Essential dataset IDs:', r001 && d0010 ? 'R001 and D0010 present' : 'missing')
  console.log('Migration status:', failedMigrations.length ? 'failed migrations present' : 'no failed migrations detected')
  if (!ok) process.exitCode = 1
} catch (error) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'DATABASE_ERROR'
  console.error('Database verification failed:', code)
  process.exitCode = 1
} finally {
  await p.$disconnect()
}