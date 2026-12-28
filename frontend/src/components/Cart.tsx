import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Minus, Plus, ShoppingBag, Trash2, ArrowRight, Clock3, ShieldCheck } from 'lucide-react'
import { useSession } from '../store/session'
import { price } from '../utils/format'
import { api, sync, mutate } from '../services/api'
import { useAction, Notice, Loading, Photo } from './Common'
import type { Cart, Preview, Order } from '../types'
export function Stepper({ line }: { line: Cart['items'][number] }) {
  const { busy, run, error } = useAction()
  const path = '/api/cart/items/' + line.dish_id
  const adjust = (n: number) =>
    run(() => (n ? mutate(path, { quantity: n }, 'PATCH') : mutate(path, undefined, 'DELETE')))
  return (
    <div>
      <div className="stepper row">
        <button
          disabled={busy}
          aria-label={'Decrease ' + line.name}
          onClick={() => adjust(line.quantity - 1)}
        >
          <Minus />
        </button>
        <strong>{line.quantity}</strong>
        <button
          aria-label={'Increase ' + line.name}
          disabled={busy || line.quantity >= 99}
          onClick={() => adjust(line.quantity + 1)}
        >
          <Plus />
        </button>
      </div>
      <Notice error={error} />
    </div>
  )
}
export function Totals({ cart: c }: { cart: Cart }) {
  return (
    <div className="stack bill">
      <div className="between">
        <span>Subtotal</span>
        {price(c.subtotal)}
      </div>
      <div className="between">
        <span>Extra charges</span>
        {price(c.extra_charges)}
      </div>
      <div className="between">
        <strong>Total</strong>
        <strong>{price(c.total)}</strong>
      </div>
      {c.eta_minutes > 0 && (
        <small className="row">
          <Clock3 />
          Estimated delivery in {c.eta_minutes} min
        </small>
      )}
    </div>
  )
}
export function CartPanel({ compact = false, review }: { compact?: boolean; review?: () => void }) {
  const { cart: c, profile: p } = useSession()
  const { run, error, busy } = useAction()
  const limit = c.limit ?? p?.budget
  const limits = c.constraints
  const canClear = !!(
    c.items.length ||
    limits?.budget ||
    limits?.max_eta ||
    limits?.allergens?.length ||
    limits?.min_spice ||
    limits?.max_spice != null ||
    (limits?.diet && limits.diet !== 'NONVEG')
  )
  return (
    <aside className="stack panel h-fit">
      <div className="between">
        <h2>Your cart</h2>
        <ShoppingBag />
      </div>
      <small>
        {p?.diet} · {p?.allergens.length ? 'Avoid ' + p.allergens.join(', ') : 'No saved allergies'} ·{' '}
        {p?.city}
      </small>
      {limit && (
        <div>
          <div className="between">
            <small>Budget</small>
            <small>
              {price(c.total)} / {price(limit)}
            </small>
          </div>
          <progress aria-label="Budget used" max={limit} value={c.total} />
        </div>
      )}
      <Notice error={c.issue || error} />
      {c.affected?.map((x) => (
        <small key={x.dish_id}>
          {x.name} · {x.reason}
        </small>
      ))}
      {!!c.affected?.length && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() => run(() => mutate('/api/cart/repair', {}))}
        >
          Remove incompatible items
        </button>
      )}
      {!c.items.length ? (
        <>
          <p>Your cart is empty.</p>
          <Link to="/discover" className="secondary">
            Browse restaurants
          </Link>
        </>
      ) : (
        <>
          <strong>{c.items[0].restaurant_name}</strong>
          {c.items.map((i) => (
            <div key={i.id} className="line">
              {!compact && <Photo cuisine={i.cuisine} />}
              <div className="stack flex-1">
                <div className="between gap-2">
                  <span>{i.name}</span>
                  <b>{price(i.line_total)}</b>
                </div>
                <small>
                  {price(i.price)} each · {i.veg_type} · {i.allergens.join(', ') || 'No declared allergens'}
                </small>
                <div className="between flex-wrap">
                  <Stepper line={i} />
                  <Link className="text-sm" to={'/restaurants/' + i.restaurant_id + '?replace=' + i.id}>
                    Replace
                  </Link>
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={'Remove ' + i.name}
                    onClick={() => run(() => mutate('/api/cart/items/' + i.id, undefined, 'DELETE'))}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {!c.issue && (
            <>
              <Totals cart={c} />
              {review ? (
                <button className="primary" onClick={review}>
                  Review order <ArrowRight />
                </button>
              ) : (
                <Link className="primary" to="/checkout">
                  Checkout <ArrowRight />
                </Link>
              )}
            </>
          )}
        </>
      )}
      {canClear && (
        <button
          className="plain"
          disabled={busy}
          onClick={() => {
            if (confirm('Clear all items and request limits?'))
              void run(() => mutate('/api/cart', undefined, 'DELETE'))
          }}
        >
          Clear cart and limits
        </button>
      )}
    </aside>
  )
}
export function CartPage() {
  const { run, busy, error } = useAction()
  const [saved, set] = useState(false)
  return (
    <main className="page narrow">
      <CartPanel />
      {useSession((s) => s.profile?.budget) && (
        <details className="panel">
          <summary>Approve a one-order budget increase</summary>
          <form
            className="stack mt-4"
            onSubmit={(e) => {
              e.preventDefault()
              const amount = Number(new FormData(e.currentTarget).get('amount'))
              void run(async () => {
                await api('/api/orders/approve-budget', { amount, approve: true })
                await sync()
                set(true)
              })
            }}
          >
            <label>
              Temporary profile limit (₹)
              <input name="amount" type="number" required min={1} max={1000000} />
            </label>
            <small>Valid for 15 minutes. Stricter limits set in chat still apply.</small>
            <button disabled={busy} className="secondary">
              Approve increase
            </button>
            {saved && <p>Increase approved. Retry your cart change.</p>}
            <Notice error={error} />
          </form>
        </details>
      )}
    </main>
  )
}
export function Deadline({ at }: { at: string }) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const seconds = Math.ceil((Date.parse(at) - now) / 1000)
  return (
    <small>
      {seconds <= 0
        ? 'Expired · preview again'
        : 'Confirm within ' + Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'}
    </small>
  )
}
export function Checkout() {
  const [params] = useSearchParams(),
    nav = useNavigate(),
    group = params.get('group')
  const [retry, bump] = useState(0)
  const [preview, set] = useState<Preview>(),
    [approved, approve] = useState(false)
  const { run, busy, error, setError } = useAction()
  const path = group ? '/api/groups/' + group + '/preview' : '/api/orders/preview'
  useEffect(() => {
    set(undefined)
    approve(false)
    setError('')
    const controller = new AbortController()
    void api<Preview>(path, {}, 'POST', controller.signal)
      .then((p) => {
        if (!controller.signal.aborted) set(p)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [path, setError, retry])
  const back = group ? '/groups/' + group : '/cart'
  async function confirmOrder() {
    if (!preview) return
    const { confirmation_id, challenge, high_value_required } = preview
    if (high_value_required && !approved) {
      await api('/api/orders/approve-high-value', { confirmation_id, challenge, approve: true })
      approve(true)
      return
    }
    const order = await api<Order>('/api/orders', { confirmation_id })
    await sync().catch(() => undefined)
    nav('/orders/' + order.order_id + '/placed', { replace: true })
  }
  return (
    <main className="page narrow">
      <div className="panel stack">
        <h1>Review {group ? 'group ' : ''}order</h1>
        {preview ? (
          <>
            <strong>{preview.items[0].restaurant_name}</strong>
            {preview.items.map((i) => (
              <div className="between" key={i.id}>
                <span>
                  {i.quantity} × {i.name}
                </span>
                {price(i.line_total)}
              </div>
            ))}
            <Totals cart={preview} />
            <p>
              {preview.delivery.label} · {preview.delivery.city}
            </p>
            <Deadline at={preview.expires_at} />
            <p className="row">
              <ShieldCheck />
              Simulation only · No charge
            </p>
            {!error && (
              <button className="primary" disabled={busy} onClick={() => run(confirmOrder)}>
                {busy
                  ? 'Checking…'
                  : preview.high_value_required && !approved
                    ? 'Approve high value ' + price(preview.total)
                    : 'Confirm Order'}
              </button>
            )}
          </>
        ) : (
          !error && <Loading />
        )}
        <Notice error={error} />
        {error && (
          <button className="secondary" onClick={() => bump((n) => n + 1)}>
            Refresh preview
          </button>
        )}
        <Link className="plain" to={back}>
          Cancel or edit
        </Link>
      </div>
    </main>
  )
}
