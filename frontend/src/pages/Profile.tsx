import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, MapPin, Sparkles } from 'lucide-react'
import { api, sync } from '../services/api'
import { useSession } from '../store/session'
import { cities, cuisines, type Address, type Dish } from '../types'
import { Allergies, DietOptions, DishCard, Loading, Notice, useAction, useLoad } from '../components/Common'
import { CartPanel } from '../components/Cart'
import { AddDish } from './Discover'
import { price } from '../utils/format'

function City({ value }: { value: string }) {
  return (
    <label>
      Delivery city
      <select name="city" defaultValue={value}>
        {cities.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  )
}
function CartIssues() {
  const issue = useSession((s) => s.cart.issue)
  return issue ? <CartPanel compact /> : null
}
function Feedback({ error, message }: { error: string; message: string }) {
  return error ? (
    <Notice error={error} />
  ) : message ? (
    <p className="success" role="status">
      {message}
    </p>
  ) : null
}
export function ProfilePage() {
  const p = useSession((s) => s.profile)!
  const { busy, error, run, setError } = useAction()
  const [message, set] = useState('')
  return (
    <main className="page narrow">
      <div className="between flex-wrap">
        <h1>Profile</h1>
        <div className="row flex-wrap">
          <Link className="chip" to="/addresses">
            <MapPin />
            Addresses
          </Link>
          <Link className="chip" to="/preferences">
            <Heart />
            Preferences
          </Link>
        </div>
      </div>
      <form
        key={p.version}
        className="panel stack"
        onChange={() => {
          set('')
          setError('')
        }}
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const number = (key: string) => (f.get(key) === '' ? null : Number(f.get(key)))
          const body = {
            displayName: f.get('displayName'),
            diet: f.get('diet'),
            allergens: f.getAll('allergens'),
            budget: number('budget'),
            preferredCuisine: f.get('preferredCuisine') || null,
            preferredSpice: number('preferredSpice'),
            memoryEnabled: f.has('memoryEnabled'),
            ...(f.get('city') !== p.city ? { city: f.get('city') } : {}),
          }
          set('')
          void run(async () => {
            await api('/api/profile', body, 'PATCH')
            await sync()
            set('Profile saved. Your cart has been checked.')
          })
        }}
      >
        <label>
          Display name
          <input name="displayName" required maxLength={64} defaultValue={p.displayName} />
        </label>
        <div className="pair">
          <City value={p.city} />
          <label>
            Diet
            <select name="diet" defaultValue={p.diet.toLowerCase()}>
              <DietOptions />
            </select>
          </label>
        </div>
        <small>
          Changing cities sets a simulated delivery point. Manage specific locations in Addresses.
        </small>
        <fieldset>
          <legend>Allergies</legend>
          <Allergies selected={p.allergens} />
        </fieldset>
        <label>
          Default budget (₹)
          <input
            type="number"
            step=".01"
            min=".01"
            max="1000000"
            name="budget"
            defaultValue={p.budget ?? ''}
            placeholder="No default limit"
          />
        </label>
        <div className="pair">
          <label>
            Preferred cuisine
            <select name="preferredCuisine" defaultValue={p.preferredCuisine ?? ''}>
              <option value="">Any</option>
              {cuisines.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Preferred spice
            <select name="preferredSpice" defaultValue={p.preferredSpice ?? ''}>
              <option value="">Any</option>
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="row">
          <input name="memoryEnabled" type="checkbox" defaultChecked={p.memoryEnabled} />
          Remember delivered orders for suggestions
        </label>
        <small>Changing this setting clears learned preferences. Your order history stays available.</small>
        <button className="primary" disabled={busy}>
          Save profile
        </button>
        <Feedback message={message} error={error} />
      </form>
      <CartIssues />
    </main>
  )
}
export function Addresses() {
  const { profile: p } = useSession()
  const { data, error, reload } = useLoad<Address[]>('/api/addresses')
  const action = useAction()
  const [editing, edit] = useState<Address>(),
    [message, set] = useState('')
  const reset = () => {
    action.setError('')
    set('')
  }
  function save(path: string, body?: object, method: 'POST' | 'PATCH' | 'DELETE' = 'POST') {
    reset()
    void action.run(async () => {
      await api('/api/addresses' + path, body, method)
      edit(undefined)
      reload()
      await sync()
      set(method === 'DELETE' ? 'Address deleted.' : 'Address saved.')
    })
  }
  return (
    <main className="page narrow">
      <div className="between">
        <h1>Addresses</h1>
        <Link to="/profile">Profile →</Link>
      </div>
      {!data ? (
        <Loading error={error} />
      ) : (
        data.map((a) => (
          <article className="panel stack" key={a.id}>
            <div className="between">
              <h3>{a.label}</h3>
              {a.isDefault && <span className="tag">Default</span>}
            </div>
            <small className="row">
              <MapPin />
              {a.city} · {a.lat}, {a.lng}
            </small>
            <div className="row flex-wrap">
              <button
                disabled={action.busy}
                className="secondary"
                onClick={() => {
                  reset()
                  edit(a)
                  document.getElementById('address')?.scrollIntoView()
                }}
              >
                Edit
              </button>
              {!a.isDefault && (
                <>
                  <button
                    disabled={action.busy}
                    className="secondary"
                    onClick={() => save('/' + a.id, { isDefault: true }, 'PATCH')}
                  >
                    Make default
                  </button>
                  <button
                    disabled={action.busy}
                    className="plain"
                    onClick={() => {
                      if (confirm('Delete this address?')) save('/' + a.id, undefined, 'DELETE')
                    }}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </article>
        ))
      )}
      <Feedback error={action.error} message={message} />
      <CartIssues />
      <form
        className="panel stack"
        id="address"
        key={editing?.id ?? p!.version}
        onChange={reset}
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          save(
            editing ? '/' + editing.id : '',
            {
              label: f.get('label'),
              city: f.get('city'),
              lat: Number(f.get('lat')),
              lng: Number(f.get('lng')),
              isDefault: editing?.isDefault || f.has('default'),
            },
            editing ? 'PATCH' : 'POST',
          )
        }}
      >
        <h2>{editing ? 'Edit delivery point' : 'New delivery point'}</h2>
        <div className="pair">
          <label>
            Label
            <input name="label" defaultValue={editing?.label} required maxLength={180} placeholder="Home" />
          </label>
          <City value={editing?.city ?? p!.city} />
        </div>
        <div className="pair">
          <label>
            Latitude
            <input
              name="lat"
              type="number"
              required
              step="any"
              min="-90"
              max="90"
              defaultValue={editing?.lat}
            />
          </label>
          <label>
            Longitude
            <input
              name="lng"
              type="number"
              required
              step="any"
              min="-180"
              max="180"
              defaultValue={editing?.lng}
            />
          </label>
        </div>
        {!editing?.isDefault && (
          <label className="row">
            <input type="checkbox" name="default" />
            Use as default
          </label>
        )}
        <button className="primary" disabled={action.busy}>
          {editing ? 'Save address' : 'Add address'}
        </button>
        {editing && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              reset()
              edit(undefined)
            }}
          >
            Cancel
          </button>
        )}
      </form>
    </main>
  )
}

type Frequent = { value: string; count: number }[]
type Memory = {
  names: Record<string, string>
  dishes: Frequent
  restaurants: Frequent
  cuisines: Frequent
  average_order: number | null
  spice: string | null
  typical_hour_ist: string | null
}
export function Preferences() {
  const { profile: p, cart } = useSession()
  const memory = useLoad<Memory>('/api/preferences#' + p!.version)
  const rec = useLoad<{ meal: string; temp: number | null; dishes: Dish[] }>(
    '/api/recommendations#' + p!.version + '-' + cart.cart_version,
  )
  const { run, error, busy } = useAction()
  const m = memory.data
  const enabled = p!.memoryEnabled
  const [savingMemory, optimistic] = useState<boolean>()
  const [message, set] = useState('')
  function change(clear = false) {
    if (clear && !confirm('Forget learned preferences? Your order history will remain.')) return
    set('')
    if (!clear) optimistic(!enabled)
    void run(async () => {
      if (clear) await api('/api/preferences', undefined, 'DELETE')
      else {
        await api('/api/profile', { memoryEnabled: !enabled }, 'PATCH')
        await sync()
      }
      memory.reload()
      rec.reload()
      set(clear ? 'Preference memory cleared.' : 'Memory setting updated.')
    }).finally(() => optimistic(undefined))
  }
  return (
    <main className="page">
      <div className="between flex-wrap">
        <h1>Preferences</h1>
        <Link to="/profile">Edit profile →</Link>
      </div>
      <div className="panel stack">
        <div className="between flex-wrap">
          <h2>Preference memory</h2>
          <label className="row">
            <input
              type="checkbox"
              checked={savingMemory ?? enabled}
              disabled={busy}
              onChange={() => change()}
            />
            Remember delivered orders
          </label>
        </div>
        <small>Switching memory on or off starts a fresh history for recommendations.</small>
        {!m ? (
          <Loading error={memory.error} />
        ) : !m.dishes.length ? (
          <p>
            {enabled
              ? 'No favourites yet. Delivered orders will help Genie learn your usual.'
              : 'Memory is off. Meal suggestions still respect your profile.'}
          </p>
        ) : (
          <>
            <div className="fields">
              {(
                [
                  ['Favourite dishes', m.dishes],
                  ['Frequent restaurants', m.restaurants],
                  ['Preferred cuisines', m.cuisines],
                ] as const
              ).map(([title, list]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  {list.map((x) => (
                    <p className="mt-2" key={x.value}>
                      {m.names[x.value] ?? x.value} · {x.count}×
                    </p>
                  ))}
                </div>
              ))}
            </div>
            <p>
              Average spend {price(m.average_order!)} · Typically around{' '}
              {m.typical_hour_ist?.padStart(2, '0')}:00 IST · Usual spice {m.spice}/5
            </p>
            <div className="row flex-wrap">
              <Link className="primary" to="/chat" state={{ draft: 'Order my usual' }}>
                <Sparkles />
                Order my usual
              </Link>
              <button className="secondary" disabled={busy} onClick={() => change(true)}>
                Clear preference memory
              </button>
            </div>
          </>
        )}
        <Feedback error={error} message={message} />
      </div>
      {!rec.data ? (
        <Loading error={rec.error} />
      ) : (
        <>
          <h2>
            {rec.data.meal} suggestions · {p?.city}
            {rec.data.temp != null ? ' · ' + rec.data.temp + ' °C' : ''}
          </h2>
          <small>
            Based on time of day, your profile and any remembered orders. Photos illustrate the cuisine.
          </small>
          {rec.data.dishes.length ? (
            <div className="cards">
              {rec.data.dishes.map((d) => (
                <DishCard key={d.id} dish={d}>
                  <AddDish dish={d} />
                </DishCard>
              ))}
            </div>
          ) : (
            <p>No suggestions fit your current limits.</p>
          )}
        </>
      )}
    </main>
  )
}
