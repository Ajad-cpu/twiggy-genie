import { locked, json } from '../config/db.js'
function frequent(values: string[]) {
  const counts = new Map<string, number>()
  for (const key of values) counts.set(key, (counts.get(key) ?? 0) + 1)
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([value, count]) => ({ value, count }))
}
export const preferences = (userId: string) =>
  locked(userId, async (tx) => {
    const memory = await tx.userPreference.findUnique({ where: { userId } })
    const enabled=(await tx.userProfile.findUniqueOrThrow({where:{userId}})).memoryEnabled
    const orders = !enabled ? [] : await tx.order.findMany({
      where: { userId, status: 'DELIVERED', createdAt: { gt: memory?.since ?? undefined } },
      include: { restaurant: true, items: true },
    })
    const items = orders.flatMap((o) => o.items)
    const summary = {
      names:Object.fromEntries([...items.map(i=>[i.dishId,i.name]),...orders.map(o=>[o.restaurantId,o.restaurant.name])]),
      dishes: frequent(items.map((i) => i.dishId)),
      cuisines: frequent(orders.map((o) => o.restaurant.cuisine)),
      restaurants: frequent(orders.map((o) => o.restaurantId)),
      average_order: orders.length
        ? Math.round(orders.reduce((s, o) => s + o.totalPaise, 0) / orders.length) / 100
        : null,
      spice: frequent(items.map((i) => String(i.spiceLevel)))[0]?.value ?? null,
      typical_hour_ist:
        frequent(orders.map((o) => String(new Date(o.createdAt.getTime() + 19800000).getUTCHours())))[0]
          ?.value ?? null,
    }
    await tx.userPreference.upsert({
      where: { userId },
      create: { userId, summary: json(summary) },
      update: { summary: json(summary) },
    })
    return summary
  })
export const clearPreferences = (userId: string) =>
  locked(userId, async (tx) => {
    const since = new Date()
    await tx.userPreference.upsert({
      where: { userId },
      create: { userId, since },
      update: { since, summary: {} },
    })
    return { cleared: true }
  })
