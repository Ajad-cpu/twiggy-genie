export type Auth = { token: string; refresh_token: string }
export type Dish = {
  id: string
  dish_id: string
  name: string
  price: number
  rating: number
  restaurant_name: string
  restaurant_id: string
  cuisine: string
  veg_type: string
  jain_friendly: boolean
  prep_minutes: number
  eta_minutes: number
  spice_level: number
  allergens: string[]
}
export type Restaurant = {
  id: string
  name: string
  city: string
  rating: number
  cuisine: string
  is_open: boolean
  price_band: number
  from_price: number
  open_hours: string
  eta_minutes: number
  compatible: number
}
export type Results = {
  restaurants: Restaurant[]
  dishes: Dish[]
  total_dishes: number
  total_restaurants: number
}
export type Cart = {
  constraints?: {
    budget?: number
    max_eta?: number
    allergens?: string[]
    min_spice?: number
    max_spice?: number
    diet?: string
  }
  items: (Dish & { quantity: number; line_total: number })[]
  total: number
  subtotal: number
  extra_charges: number
  limit?: number
  eta_minutes: number
  cart_version: number
  issue?: string
  affected?: { dish_id: string; name: string; reason: string }[]
}
export type Address = {
  id: string
  city: string
  label: string
  lat: number
  lng: number
  isDefault: boolean
}
export type Profile = {
  city: string
  diet: string
  demo: boolean
  displayName: string
  budget: number | null
  allergens: string[]
  preferredSpice: number | null
  preferredCuisine: string | null
  memoryEnabled: boolean
  address: Address
  version: number
}
export type Preview = Cart & {
  confirmation_id: string
  challenge: string | null
  expires_at: string
  delivery: Address
  high_value_required: boolean
}
export type Order = {
  order_id: string
  status: string
  restaurant_name: string
  total: number
  created_at: string
  eta_minutes: number
  items: { dish_id: string; name: string; quantity: number; price: number }[]
  events: { id: number; status: string; at: string }[]
}
export type Update = {
  cart_version?: number
  state?: string
  tokens?: number | null
  conversation_id?: string
  id?: number
  text?: string
  tool?: string
  label?: string
  code?: string
  durationMs?: number
  provider?: string
  dishes?: Dish[]
  count?: number
  order_id?: string
  status?: string
  high_value?: boolean
  total?: number
  expires_at?: string
  version?: number
  items?: Cart['items']
  delivery?: Address
  eta_minutes?: number
}
export const cities = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
export const cuisines = [
  'South Indian',
  'Chinese',
  'Biryani',
  'Street Food',
  'Healthy',
  'Desserts',
  'North Indian',
  'Seafood',
]
export const diets = { veg: 'Vegetarian', jain: 'Jain', eggetarian: 'Eggetarian', nonveg: 'Non-vegetarian' }
export const allergens = ['peanut', 'tree_nut', 'dairy', 'soy', 'gluten', 'shellfish', 'egg']
