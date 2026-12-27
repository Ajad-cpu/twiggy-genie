import type { Restaurant } from '@prisma/client'
// Expose only an explicit set of safe metadata to tools and agents.
export const restaurantInfo = (r: Restaurant) => ({
  id: r.id,
  restaurant_id: r.id,
  name: r.name,
  city: r.city,
  cuisine: r.cuisine,
  rating: r.rating,
  is_open: r.isOpen,
  open_hours: r.openHours,
  price_band: r.priceBand,
  lat: r.lat,
  lng: r.lng,
})
