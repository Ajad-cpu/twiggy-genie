import {create} from 'zustand'
import type {Auth,Cart,Profile} from '../types'
type Store={auth?:Auth;cart:Cart;profile?:Profile;setAuth:(auth?:Auth)=>void;setCart:(cart:Cart)=>void;setProfile:(p:Profile)=>void}
const blank:Cart={cart_version:0,items:[],total:0,subtotal:0,extra_charges:0,eta_minutes:0}
function restore(){
 try{return JSON.parse(sessionStorage.getItem('twiggy.session')||'null') as Auth|null}catch{return null}
}
export const useSession=create<Store>((set)=>({
 auth:restore()??undefined,cart:blank,
 setAuth:auth=>{
 if(auth)sessionStorage.setItem('twiggy.session',JSON.stringify(auth))
 else sessionStorage.removeItem('twiggy.session')
 set(auth?{auth}:{auth:undefined,cart:blank,profile:undefined})
 },
 setCart:cart=>set(s=>cart.cart_version>=s.cart.cart_version?{cart}:{}),
 setProfile:profile=>set({profile})
}))
