import { z } from 'zod'
import {
  search,
  restaurantId,
  add,
  replace,
  confirmation,
  orderKey,
  dishId,
  quantity,
  constraints,
} from '../../types/input.js'
import { catalogue } from '../../services/catalogue.js'
import { mutate, viewCart } from '../../services/cart.js'
import { preview, place, history, track, cancel } from '../../services/orders.js'
import { profileFor } from '../../services/profile.js'
import { preferences } from '../../agent/memory.js'
import * as out from '../schemas/output.js'
import { check } from '../../utils/errors.js'
const none = z.strictObject({})
function tool<T extends z.ZodObject>(
  description: string,
  input: T,
  output: z.ZodObject,
  run: (userId: string, args: z.output<T>) => Promise<unknown>,
) {
  return {
    description,
    input,
    output,
    call: async (userId: string, args: unknown) => output.parse(await run(userId, input.parse(args))),
  }
}
export const tools = {
  search_restaurants: tool(
    'Find safe local dishes and restaurants. Prices are INR and ETA is simulated in minutes.',
    search,
    out.results,
    (u, f) => catalogue(u, f),
  ),
  get_menu: tool(
    'List matching safe dishes at a restaurant.',
    search.extend({ restaurant_id: restaurantId }),
    out.results,
    (u, { restaurant_id, ...f }) => catalogue(u, f, restaurant_id),
  ),
  add_to_cart: tool(
    'Add a dish. Pass all user restrictions. Only replace_cart after explicit permission to discard previous items.',
    add,
    out.cart,
    (u, { dish_id, quantity, replace_cart, ...rules }) =>
      mutate(u, { kind: 'add', id: dish_id, quantity, replace_cart }, rules),
  ),
  view_cart: tool('Read current validated cart.', none, out.cart, viewCart),
  preview_order: tool(
    'Show final simulated order, charges and time for explicit confirmation.',
    none,
    out.previewResult,
    u=>preview(u),
  ),
  place_order: tool(
    'Only after user approval of this exact preview. High totals need a separate approval via REST.',
    confirmation,
    out.order,
    (u, x) => place(u, x.confirmation_id),
  ),
  track_order: tool('Read your order status and events.', orderKey, out.order, (u, x) =>
    track(u, x.order_id),
  ),
  cancel_order: tool('Cancel your order before dispatch.', orderKey, out.order, (u, x) =>
    cancel(u, x.order_id),
  ),
  update_cart_item: tool(
    'Set quantity of a cart dish.',
    constraints.extend({ dish_id: dishId, quantity }),
    out.cart,
    (u, { dish_id, quantity, ...rules }) => mutate(u, { kind: 'update', id: dish_id, quantity }, rules),
  ),
  remove_cart_item: tool(
    'Remove a dish from your cart.',
    z.strictObject({ dish_id: dishId }),
    out.cart,
    (u, x) => mutate(u, { kind: 'remove', id: x.dish_id }),
  ),
  replace_cart_item: tool(
    'Replace one item with another dish.',
    replace.extend({revise_spice:z.boolean().optional()}),
    out.cart,
    (u, { dish_id, new_dish_id, quantity, revise_spice,...rules }) =>
      mutate(u, { kind: 'replace', id: dish_id, next: new_dish_id, quantity }, rules,revise_spice),
  ),
  clear_cart: tool('Explicitly clear cart and per-order constraints.', none, out.cart, (u) =>
    mutate(u, { kind: 'clear' }),
  ),
  repair_cart: tool(
    'Remove cart items that conflict with the active dietary, allergy, budget or ETA constraints.',
    none,
    out.cart,
    (u) => mutate(u, { kind: 'repair' }),
  ),
  constrain_cart: tool(
    'Persist stricter per-order constraints without changing the user profile.',
    constraints.extend({revise_spice:z.boolean().optional()}),
    out.cart,
    (u, {revise_spice,...f}) => {
      check(Object.keys(f).length, 'INVALID_INPUT', 'Supply a constraint.')
      return mutate(u, { kind: 'restrict' }, f,revise_spice)
    },
  ),
  get_profile: tool('Read your own delivery profile.', none, out.user, (u) => profileFor(u)),
  get_order_history: tool('Read your recent orders.', none, out.orders, history),
  get_order_quote: tool('Get totals without creating a confirmation.', none, out.cart, viewCart),
  get_preferences: tool('Get preferences from completed orders.', none, out.memory, preferences),
}
export type ToolName = keyof typeof tools
