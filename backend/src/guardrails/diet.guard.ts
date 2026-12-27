import { type Diet, type DishType } from '@prisma/client'
const diets: Diet[] = ['NONVEG', 'EGGETARIAN', 'VEG', 'JAIN']
export const stricter = (a: Diet, b?: Diet) => diets[Math.max(diets.indexOf(a), diets.indexOf(b ?? a))]
export function permitted(diet: Diet, dish: { vegType: DishType; jainFriendly: boolean }) {
  return (
    diet === 'NONVEG' ||
    (diet === 'EGGETARIAN' && dish.vegType === 'EGG') ||
    (dish.vegType === 'VEG' && (diet !== 'JAIN' || dish.jainFriendly))
  )
}
