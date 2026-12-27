import { check } from '../utils/errors.js'
import type { Restaurant } from '@prisma/client'
export function available(r: Restaurant, city: string) {
  check(r.isOpen, 'RESTAURANT_CLOSED', 'The restaurant is closed.')
  check(r.city === city, 'CITY_MISMATCH', 'Choose a restaurant in your delivery city.')
}
type Point = { lat: number; lng: number }
export function eta(a: Point, b: Point, prep: number) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return prep + Math.ceil(((2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h))) * 1.3) / 20) * 60)
}
