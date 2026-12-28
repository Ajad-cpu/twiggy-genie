import { create } from 'zustand'
import type { Auth, Cart, Profile } from '../types'
type Store = {
  generation: number
  refresh: (auth: Auth) => void
  auth?: Auth
  cart: Cart
  profile?: Profile
  setAuth: (auth?: Auth) => void
  setCart: (cart: Cart) => void
  setProfile: (p: Profile) => void
}
const blank: Cart = { cart_version: 0, items: [], total: 0, subtotal: 0, extra_charges: 0, eta_minutes: 0 }
function restore() {
  try {
    return JSON.parse(sessionStorage.getItem('twiggy.session') || 'null') as Auth | null
  } catch {
    return null
  }
}
export const useSession = create<Store>((set) => ({
  generation: 0,
  auth: restore() ?? undefined,
  cart: blank,
  refresh: (auth) => {
    sessionStorage.setItem('twiggy.session', JSON.stringify(auth))
    set({ auth })
  },
  setAuth: (auth) => {
    if (auth) sessionStorage.setItem('twiggy.session', JSON.stringify(auth))
    else sessionStorage.removeItem('twiggy.session')
    set((s) => ({ generation: s.generation + 1, auth, cart: blank, profile: undefined }))
  },
  setCart: (cart) => set((s) => (cart.cart_version >= s.cart.cart_version ? { cart } : {})),
  setProfile: (profile) =>
    set((s) => (!s.profile || profile.version >= s.profile.version ? { profile } : {})),
}))
