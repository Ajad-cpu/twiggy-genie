import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Search,
  Star,
  Clock3,
  SlidersHorizontal,
  ArrowRight,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  MapPin,
} from 'lucide-react'
import { useSession } from '../store/session'
import { api, sync, mutate, ApiError } from '../services/api'
import { cities, cuisines, type Dish, type Restaurant, type Results } from '../types'
import { Allergies, DishCard, Loading, Photo, Notice, useAction, useLoad } from '../components/Common'
import { Stepper } from '../components/Cart'
import { price } from '../utils/format'
function Filters({ menu = false }: { menu?: boolean }) {
  const [q, set] = useSearchParams()
  const profile = useSession((s) => s.profile)!
  const { error, busy, run } = useAction()
  const change = (k: string, v: string) => {
    const next = new URLSearchParams(q)
    if (v) next.set(k, v)
    else next.delete(k)
    next.delete('page')
    set(next, { replace: true })
  }
  const [open, toggle] = useState(false)
  return (
    <div className="stack">
      <div className={menu ? 'filters menu-search' : 'filters'}>
        <label className="search">
          <Search />
          <input
            aria-label="Search"
            value={q.get('q') || ''}
            placeholder={menu ? 'Search this menu' : 'Dishes, restaurants or cuisines'}
            onChange={(e) => change('q', e.target.value)}
            maxLength={100}
          />
        </label>
        {!menu && (
          <>
            <select
              aria-label="Delivery city"
              value={profile.city}
              disabled={busy}
              onChange={(e) => {
                const city = e.target.value
                if (
                  confirm(
                    'Set your default delivery point to simulated ' +
                      city +
                      '? Your cart will be checked again.',
                  )
                )
                  void run(async () => {
                    await api('/api/profile', { city }, 'PATCH')
                    await sync()
                    set({})
                  })
              }}
            >
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Sort"
              value={q.get('sort') || ''}
              onChange={(e) => change('sort', e.target.value)}
            >
              <option value="">Recommended</option>
              <option value="rating">Top rated</option>
              <option value="price">Lowest price</option>
              <option value="eta">Fastest</option>
            </select>
          </>
        )}
        <button className="secondary" aria-expanded={open} onClick={() => toggle(!open)}>
          <SlidersHorizontal />
          Filters
        </button>
        {q.size > 0 && (
          <button
            className="plain"
            onClick={() => set(menu && q.has('replace') ? { replace: q.get('replace')! } : {})}
          >
            Reset
          </button>
        )}
      </div>
      <Notice error={error} />
      {open && (
        <div className="panel stack">
          <div className="fields">
            {!menu && (
              <label>
                Cuisine
                <select value={q.get('cuisine') || ''} onChange={(e) => change('cuisine', e.target.value)}>
                  <option value="">All</option>
                  {cuisines.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Diet
              <select
                value={q.get('classification') ? 'meat' : q.get('diet') || ''}
                onChange={(e) => {
                  const v = e.target.value
                  const next = new URLSearchParams(q)
                  next.delete('diet')
                  next.delete('classification')
                  next.delete('page')
                  if (v) next.set(v === 'meat' ? 'classification' : 'diet', v === 'meat' ? 'nonveg' : v)
                  set(next)
                }}
              >
                <option value="">My profile</option>
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain-friendly</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="meat">Non-vegetarian only</option>
              </select>
            </label>
            {(
              [
                ['max_price', 'Max dish price (₹)', 1000000],
                ['max_eta', 'Within minutes', 600],
                ['spice_level', 'Spice level', 5],
                ['min_rating', 'Minimum rating', 5],
              ] as const
            ).map(([k, title, max]) => (
              <label key={k}>
                {title}
                <input
                  type="number"
                  min={k === 'spice_level' || k === 'min_rating' ? 0 : 1}
                  max={max}
                  step={k === 'min_rating' ? 0.1 : 1}
                  value={q.get(k) || ''}
                  onChange={(e) => change(k, e.target.value)}
                />
              </label>
            ))}
            {!menu && (
              <label>
                Availability
                <select
                  value={q.get('is_open') || 'true'}
                  onChange={(e) => change('is_open', e.target.value)}
                >
                  <option value="true">Open</option>
                  <option value="false">Closed · info only</option>
                </select>
              </label>
            )}
          </div>
          <fieldset>
            <legend>Also exclude</legend>
            <Allergies
              selected={q.get('allergens')?.split(',') ?? []}
              onChange={(a) => change('allergens', a.join(','))}
            />
          </fieldset>
        </div>
      )}
    </div>
  )
}
export function Discover() {
  const [q, set] = useSearchParams()
  const p = useSession((s) => s.profile)!
  const v = useSession((s) => s.cart.cart_version)
  const params = new URLSearchParams(q)
  params.set('limit', '12')
  params.set('city', p.city)
  const { data, error } = useLoad<Results>('/api/restaurants?' + params + '#' + v + '-' + p.version)
  const page = Number(q.get('page') || 1)
  function move(page: number) {
    q.set('page', String(page))
    set(q)
    window.scrollTo(0, 0)
  }
  return (
    <main className="page">
      <div className="between flex-wrap gap-4">
        <div>
          <p className="eyebrow row">
            <MapPin />
            {p.city} · {p.diet}
          </p>
          <h1>What sounds good?</h1>
        </div>
        <Link className="primary" to="/chat">
          <Sparkles />
          Ask Genie
        </Link>
      </div>
      <Filters />
      {!data ? (
        <Loading error={error} />
      ) : (
        <>
          <div className="between flex-wrap gap-2">
            <h2>{data.total_restaurants} restaurants</h2>
            <small>Cuisine photos are illustrative</small>
          </div>
          <div className="cards">
            {data.restaurants.map((r) => (
              <Link
                key={r.id}
                className="restaurant panel"
                to={{
                  pathname: '/restaurants/' + r.id,
                  search: new URLSearchParams(
                    [...q].filter(
                      ([key]) => !['page', 'is_open', 'sort', 'min_rating', 'cuisine'].includes(key),
                    ),
                  ).toString(),
                }}
              >
                <Photo cuisine={r.cuisine} />
                <div className="stack p-5">
                  <div className="between">
                    <h3>{r.name}</h3>
                    <b className="tag">
                      <Star fill="currentColor" />
                      {r.rating}
                    </b>
                  </div>
                  <div className="between">
                    <span>{r.cuisine}</span>
                    {r.is_open ? (
                      <span className="row">
                        <Clock3 />
                        From {r.eta_minutes} min
                      </span>
                    ) : (
                      <b>Closed</b>
                    )}
                  </div>
                  <div className="between">
                    <small>
                      {r.is_open
                        ? 'Open · ' + r.compatible + ' compatible · From ' + price(r.from_price)
                        : '0 available · Price band ' + r.price_band + '/4'}
                    </small>
                    <ArrowRight />
                  </div>
                </div>
              </Link>
            ))}
          </div>
          {!data.restaurants.length && (
            <p>No matches. Try clearing filters or checking your profile and cart limits.</p>
          )}
          {data.total_restaurants > 12 && (
            <div className="row justify-center">
              <button
                className="icon secondary"
                disabled={page <= 1}
                aria-label="Previous page"
                onClick={() => move(page - 1)}
              >
                <ChevronLeft />
              </button>
              {page} / {Math.ceil(data.total_restaurants / 12)}
              <button
                className="icon secondary"
                aria-label="Next page"
                disabled={page * 12 >= data.total_restaurants}
                onClick={() => move(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
    </main>
  )
}
export function AddDish({ dish: d, replace }: { dish: Dish; replace?: string | null }) {
  const { run, error, busy } = useAction(),
    nav = useNavigate()
  const line = useSession((s) => s.cart.items.find((i) => i.id === d.id))
  async function add() {
    if (replace) {
      await mutate('/api/cart/replace', { dish_id: replace, new_dish_id: d.id })
      nav('/cart')
      return
    }
    try {
      await mutate('/api/cart/items', { dish_id: d.id })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'RESTAURANT_CHANGE_REQUIRED') {
        if (confirm('Replace every item in your cart with ' + d.name + '?'))
          await mutate('/api/cart/items', { dish_id: d.id, replace_cart: true })
      } else throw e
    }
  }
  return (
    <div>
      {line ? (
        replace ? (
          <span className="tag">In cart</span>
        ) : (
          <Stepper line={line} />
        )
      ) : (
        <button className="secondary" disabled={busy} onClick={() => run(add)}>
          {replace ? 'Replace' : 'Add to cart'}
        </button>
      )}
      <Notice error={error} />
    </div>
  )
}
export function MenuPage() {
  const { id } = useParams(),
    [q] = useSearchParams()
  const path = '/api/restaurants/' + id
  const { data: r, error } = useLoad<Restaurant>(path)
  const params = new URLSearchParams(q)
  params.delete('replace')
  const revision = useSession((s) => s.profile!.version + '-' + s.cart.cart_version)
  const menu = useLoad<Results>(r?.is_open ? path + '/menu?' + params + '#' + revision : '')
  if (!r)
    return (
      <main className="page">
        <Link to="/discover">Back to discovery</Link>
        <Loading error={error} />
      </main>
    )
  return (
    <main className="page">
      <Link className="row" to="/discover">
        <ChevronLeft />
        Restaurants
      </Link>
      <div className="panel details">
        <Photo cuisine={r.cuisine} />
        <div className="stack">
          <p className="eyebrow">
            {r.city} · {r.cuisine}
          </p>
          <h1>{r.name}</h1>
          <p className="row">
            <Star />
            <span>
              {r.rating} · Price band {r.price_band}/4 · {r.is_open ? 'Open' : 'Closed'} ·{' '}
              <span className="whitespace-nowrap">{r.open_hours}</span>
            </span>
          </p>
          <small>Illustrative cuisine photo</small>
        </div>
      </div>
      {r.is_open ? (
        <>
          <h2>{q.has('replace') ? 'Choose a replacement' : 'Menu'}</h2>
          <Filters menu />
          {menu.data ? (
            <div className="cards">
              {menu.data.dishes.map((d) => (
                <DishCard key={d.id} dish={d}>
                  <AddDish dish={d} replace={q.get('replace')} />
                </DishCard>
              ))}
              {!menu.data.dishes.length && <p>No dishes meet the current filters and limits.</p>}
            </div>
          ) : (
            <Loading error={menu.error} />
          )}
        </>
      ) : (
        <p>This restaurant is closed. Ordering is unavailable.</p>
      )}
    </main>
  )
}
