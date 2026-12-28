import {db,type Tx} from '../config/db.js'
import {check} from '../utils/errors.js'
import {context,validateDish,combine} from './rules.js'
import {quote} from './cart.js'
import {enforceBudget} from '../guardrails/budget.guard.js'
import {allergens} from '../types/input.js'
import {Prisma} from '@prisma/client'

export async function lockGroup(tx:Tx,id:string){
  await tx.$queryRaw`SELECT id FROM "GroupOrder" WHERE id=${id} FOR UPDATE`
}
export async function loadGroup(tx:Tx,id:string,userId:string,host=false,open=true){
 const group=await tx.groupOrder.findUnique({where:{id},include:{members:{orderBy:{userId:'asc'},include:{user:{select:{displayName:true}},items:{include:{dish:{include:{restaurant:true,allergens:true}}},orderBy:{createdAt:'asc'}}}}}})
 check(group && group.members.some(m=>m.userId===userId),'GROUP_NOT_FOUND','Group not found.',404)
 check(!host||group.ownerId===userId,'HOST_ONLY','Only the host can do that.',403)
 check(!open||!group.closedAt,'GROUP_CLOSED','This group has closed.',409)
 return group
}
export type Group=Awaited<ReturnType<typeof loadGroup>>
export async function validateGroup(tx:Tx,id:string,userId:string,hostOnly=true) {
 const g=await loadGroup(tx,id,userId,hostOnly)
 // All group writers first lock the group, then participant profiles in a stable order.
 await tx.$queryRaw`SELECT "userId" FROM "UserProfile" WHERE "userId" IN (${Prisma.join(g.members.map(m=>m.userId))}) ORDER BY "userId" FOR UPDATE`
 const profiles=await tx.userProfile.findMany({where:{userId:{in:g.members.map(m=>m.userId)}},include:{allergens:true},orderBy:{userId:'asc'}})
 const c=await context(tx,g.ownerId,{},true)
 const lines=new Map<string,number>()
 for(const member of g.members){
   let spent=0
   for(const item of member.items){
     const {dish,dishId,quantity}=item
     for(const p of profiles){
       if(!item.shared&&p.userId!==member.userId)continue
       validateDish({...c,rules:combine(c.rules,{diet:p.diet,allergens:allergens.parse(p.allergens.map(a=>a.name))})},dish)
     }
     lines.set(dishId,(lines.get(dishId)??0)+quantity)
     spent+=dish.pricePaise*quantity
   }
   const cap=profiles.find(p=>p.userId===member.userId)?.budgetPaise
   if(cap)enforceBudget(spent,cap/100)
 }
 const current=await quote(tx,c,[...lines].sort().map(([dishId,quantity])=>({dishId,quantity})))
 return {c,current,groupVersion:g.version,participantVersions:Object.fromEntries(profiles.map(p=>[p.userId,p.version]))}
}
export function groupTransaction<T>(id:string,action:(tx:Tx)=>Promise<T>){
 return db.$transaction(async tx=>{await lockGroup(tx,id);return action(tx)},{timeout:15000})
}
export function describeGroup(g:Group,userId:string){
 let total=0
 const members=g.members.map((m,i)=>{
  const items=m.items.map(({id,dish,quantity,shared})=>({id,dish_id:dish.id,name:dish.name,restaurant_id:dish.restaurantId,restaurant_name:dish.restaurant.name,quantity,shared,price:dish.pricePaise/100}))
  const spent=m.items.reduce((s,i)=>s+i.quantity*i.dish.pricePaise,0)
  total+=spent
  return {number:i+1,name:m.user.displayName,host:m.userId===g.ownerId,me:m.userId===userId,spent:spent/100,items}
 })
 return {id:g.id,createdAt:g.createdAt,version:g.version,host:g.ownerId===userId,closed:!!g.closedAt,expiresAt:g.expiresAt,orderId:g.orderId,members,total:total/100}
}
