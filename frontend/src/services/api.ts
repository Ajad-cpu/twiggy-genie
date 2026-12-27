import {useSession} from '../store/session'
import type {Auth,Update,Cart,Profile} from '../types'
export const base=(import.meta.env.VITE_API_URL??'').replace(/\/$/,'')
type Method='GET'|'POST'|'PATCH'|'DELETE'
export class ApiError extends Error{constructor(public code:string,message:string){super(message)}}
let refreshing:Promise<void>|undefined
async function request(path:string,data?:unknown,signal?:AbortSignal,method:Method=data===undefined?'GET':'POST',retry=true):Promise<Response>{
 const {auth,setAuth}=useSession.getState()
 const response=await fetch(base+path,{method,signal,redirect:'error',headers:{...(auth?{authorization:'Bearer '+auth.token}:{}),...(data===undefined?{}:{'content-type':'application/json'})},body:JSON.stringify(data)})
 if(response.status===401&&auth&&retry){
 if(auth===useSession.getState().auth){
 refreshing??=request('/api/auth/refresh',{refresh_token:auth.refresh_token},undefined,'POST',false).then(r=>r.json()).then((a:Auth)=>{if(useSession.getState().auth===auth)setAuth(a)}).catch(e=>{if(useSession.getState().auth===auth&&e.code==='UNAUTHORIZED')setAuth()}).finally(()=>{refreshing=undefined})
 await refreshing
 }
 const current=useSession.getState().auth
 if(current&&current!==auth)return request(path,data,signal,method,false)
 }
 if(!response.ok){
 const info=await response.json().catch(()=>({}))
 throw new ApiError(info.code,info.message||'Unable to reach Twiggy. Please retry.')
 }
 return response
}
export async function api<T>(path:string,data?:unknown,method?:Method,signal?:AbortSignal):Promise<T>{
 return (await request(path,data,signal,method)).json()
}
export async function sync(){
 const state=useSession.getState()
 const [profile,cart]=await Promise.all([api<Profile>('/api/profile'),api<Cart>('/api/cart/status')])
 if(useSession.getState().auth===state.auth){state.setProfile(profile);state.setCart(cart)}
}
export async function mutate(path:string,data?:unknown,method?:Method){
 const state=useSession.getState()
 const updated=await api<Cart>(path,data,method)
 if(state.auth===useSession.getState().auth)state.setCart(updated)
 else await sync()
}
export async function stream(path:string,data:unknown,onEvent:(event:string,payload:Update)=>void,signal?:AbortSignal){
 const response=await request(path,data,signal)
 const reader=response.body!.pipeThrough(new TextDecoderStream()).getReader()
 let buffer=''
 while(true){
 const {done,value}=await reader.read()
 if(done)break
 buffer+=value
 const parts=buffer.split('\n\n')
 buffer=parts.pop()??''
 for(const part of parts){
 if(!part.startsWith('event: '))continue
 const [event,line]=part.split('\n')
 onEvent(event.slice(7),JSON.parse(line.slice(6)))
 }
 }
}
