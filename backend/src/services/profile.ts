import type { Diet } from '@prisma/client'
import type { z } from 'zod'
import { db, locked, type Tx } from '../config/db.js'
import { centers, type profile, type address } from '../types/input.js'
import { owned } from '../guardrails/ownership.guard.js'
import { check } from '../utils/errors.js'
type Profile = z.infer<typeof profile>
type Address = z.infer<typeof address>
const tags = (list: string[]) => [...new Set(list)].map((name) => ({ name }))
function simulated(city: Profile['city']) {
  const [lat, lng] = centers[city]
  return { city, label: 'Simulated delivery point', lat, lng, isDefault: true }
}
export function createUser(data: Profile, email: string, passwordHash?: string, demo=false) {
  return db.user.create({
    data: {
      email,
      passwordHash,
      demo,displayName:data.displayName,evaluation: !passwordHash && !demo,
      profile: {
        create: {
          diet: data.diet.toUpperCase() as Diet,
          budgetPaise: data.budget ? Math.round(data.budget * 100) : null,
          allergens: { create: tags(data.allergens) },
        },
      },
      addresses: { create: simulated(data.city) },
      cart: { create: {} },
    },
    select: { id: true },
  })
}
export async function profileFor(userId: string, tx: Tx = db) {
  const p = await tx.userProfile.findUniqueOrThrow({ where: { userId }, include: { allergens: true,user:{select:{displayName:true,demo:true}} } })
  const delivery = await tx.address.findFirst({ where: { userId, isDefault: true } })
  return {
    ...p.user, preferredCuisine:p.preferredCuisine,preferredSpice:p.preferredSpice,memoryEnabled:p.memoryEnabled,
    diet: p.diet,
    allergens: p.allergens.map((a) => a.name),
    budget: p.budgetPaise === null ? null : p.budgetPaise / 100,
    version: p.version,
    city: delivery?.city,
    address: delivery,
  }
}
export const updateProfile = (userId: string, data: Partial<Profile>) =>
  locked(userId, async (tx) => {
    if(data.displayName)await tx.user.update({where:{id:userId},data:{displayName:data.displayName}})
    if(data.memoryEnabled!==undefined){
      const old=await tx.userProfile.findUniqueOrThrow({where:{userId}})
      if(old.memoryEnabled!==data.memoryEnabled) {
        const since=new Date()
        await tx.userPreference.upsert({where:{userId},create:{userId,since},update:{since,summary:{}}})
      }
    }
    if (data.city && !(await tx.address.findFirst({where:{userId,isDefault:true,city:data.city}}))) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } })
      await tx.address.create({ data: { userId, ...simulated(data.city) } })
    }
    await tx.userProfile.update({
      where: { userId },
      data: {
        version: { increment: 1 },
        preferredCuisine:data.preferredCuisine,preferredSpice:data.preferredSpice,memoryEnabled:data.memoryEnabled,
        diet: data.diet?.toUpperCase() as Diet | undefined,
        budgetPaise: data.budget ? Math.round(data.budget * 100) : data.budget,
        allergens: data.allergens ? { deleteMany: {}, create: tags(data.allergens) } : undefined,
      },
    })
    await tx.cart.update({
      where: { userId },
      data: { version: { increment: 1 } },
    })
    await tx.orderConfirmation.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: new Date() },
    })
    await tx.budgetApproval.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: new Date() },
    })
    return profileFor(userId, tx)
  })
export const changeAddress = (userId: string, id: string | null, data: Partial<Address> | null) =>
  locked(userId, async (tx) => {
    const existing = id ? owned(await tx.address.findUnique({ where: { id } }), userId) : null
    if (!data && existing) {
      check(!existing.isDefault, 'DEFAULT_ADDRESS', 'Select a different default delivery address first.')
      await tx.address.delete({ where: { id: existing.id } })
    } else if (data) {
      check(
        !existing?.isDefault || data.isDefault !== false,
        'DEFAULT_ADDRESS',
        'Select a different default delivery address first.',
      )
      if (data.isDefault)
        await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } })
      if (existing) await tx.address.update({ where: { id: existing.id }, data })
      else await tx.address.create({ data: { ...(data as Address), userId } })
    }
    await tx.userProfile.update({ where: { userId }, data: { version: { increment: 1 } } })
    return tx.address.findMany({ where: { userId } })
  })
