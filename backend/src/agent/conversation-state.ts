import type { ToolName } from '../mcp/tools/index.js'
import type { Rules } from '../types/input.js'
export const allowed = {
  IDLE: [],
  UNDERSTANDING_INTENT: ['get_profile', 'get_preferences', 'view_cart'],
  NEEDS_CLARIFICATION: [],
  SEARCHING: ['search_restaurants', 'get_menu', 'view_cart', 'get_preferences', 'get_profile'],
  RECOMMENDING: [],
  UPDATING_CART: [
    'constrain_cart',
    'add_to_cart',
    'remove_cart_item',
    'replace_cart_item',
    'clear_cart',
    'update_cart_item',
    'view_cart',
  ],
  PREVIEW_READY: ['preview_order'],
  WAITING_FOR_CONFIRMATION: [],
  HIGH_VALUE_APPROVAL: [],
  PLACING_ORDER: ['place_order'],
  TRACKING_ORDER: ['get_order_history', 'track_order', 'cancel_order'],
  COMPLETED: ['view_cart'],
} satisfies Record<string, ToolName[]>
export type State = keyof typeof allowed
export type Session = {
  pendingBudget?:number
  clarifyCount?:number
  clarifyAction?:'ADD_TO_CART'|'UPDATE_QUANTITY'|'REMOVE_ITEM'|'REPLACE_ITEM'|'CANCEL_ORDER'
  suggestionCount?:number
  active?: string
  suggestions?: string[]
  constraints?: Rules
  pending?: { confirmation_id: string; challenge: string | null; total: number; version: number;expires_at:string }
  replacement?: {
    dish_id: string
    quantity: number
    target?: string
    preference?: string
    spice_direction?: 'less' | 'more'
  }
}
export type Intent =
  | 'SEARCH_FOOD'
  | 'ADD_TO_CART'
  | 'UPDATE_QUANTITY'
  | 'REMOVE_ITEM'
  | 'REPLACE_ITEM'
  | 'VIEW_CART'
  | 'PREVIEW_ORDER'
  | 'CONFIRM_ORDER'
  | 'CANCEL_ORDER'
  | 'TRACK_ORDER'
  | 'ORDER_HISTORY'
  | 'CLARIFICATION'
  | 'CLEAR_CART'
  | 'RESTRICT'
  | 'USUAL'
  | 'APPROVE_HIGH'
  | 'APPROVE_BUDGET'
  | 'SWITCH'
export type Plan = {
  intent: Intent
  rules: Rules
  permanent?: boolean
  dish?: string
  restaurant?: string
  cuisine?: string
  count?: number
  ordinal?: number
  amount?: number
  dishId?: string
  from?: string
  reviseBudget?:boolean
  reviseSpice?:boolean
  cheaper?:boolean
}
