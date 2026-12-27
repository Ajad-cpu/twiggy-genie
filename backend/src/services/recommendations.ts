import {z} from 'zod'
import {env} from '../config/env.js'
import {city,centers} from '../types/input.js'
import {profileFor} from './profile.js'
import {preferences} from '../agent/memory.js'
import {catalogue} from './catalogue.js'
const periods=[
 {meal:'Breakfast',match:/dosa|idli|upma|medu|paratha/i},
 {meal:'Lunch',match:/rice|thali|biryani|khichdi/i},
 {meal:'Evening snacks',match:/chaat|puri|pav|salad|roll|dabeli/i},
 {meal:'Dinner',match:/paneer|dal|curry|biryani|thali|noodles/i}
]
export function period(now=new Date()){
 const hour=new Date(+now+19800000).getUTCHours()
 return periods[hour<11?0:hour<16?1:hour<19?2:3]
}
const cache=new Map<string,{until:number,temp:number}>()
async function weather(place:string){
 if(!env.ENABLE_WEATHER)return null
 try{
 const saved=cache.get(place)
 if(saved&&saved.until>Date.now())return saved.temp
 const [lat,lng]=centers[city.parse(place)]
 const response=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lng+'&current=temperature_2m',{signal:AbortSignal.timeout(1400)})
 if(!response.ok)return null
 const temp=z.number().parse((await response.json()).current.temperature_2m)
 cache.set(place,{temp,until:Date.now()+900000})
 return temp
 }catch{return null}
}
export async function recommendations(userId:string){
 const p=await profileFor(userId)
 const [memory,temp]=await Promise.all([preferences(userId),weather(p.city!)])
 const {meal,match}=period()
 const found=await catalogue(userId,{limit:100})
 const dishes=found.dishes
 for(let page=2;dishes.length<found.total_dishes&&page<=5;page++){
  dishes.push(...(await catalogue(userId,{limit:100,page})).dishes)
 }
 const score=(d:typeof dishes[number])=>d.rating+Number(match.test(d.name))*3+
  Number(memory.dishes.some(i=>i.value===d.id))*2+Number(memory.cuisines[0]?.value===d.cuisine)+
  Number(d.cuisine===p.preferredCuisine)*2+Number(d.spice_level===(p.preferredSpice??Number(memory.spice??-1)))+
  Number(temp!==null&&(temp>30?/salad|rasmalai/:/curry|sambar/).test(d.name.toLowerCase()))
 const names=new Set()
 return {meal,temp,dishes:dishes.sort((a,b)=>score(b)-score(a)).filter(d=>{
 const base=d.name.split(' (')[0]
 if(names.has(base))return false
 names.add(base);return true
 }).slice(0,6)}
}
