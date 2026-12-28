import { useState, useEffect, type ReactNode } from 'react'
import { LoaderCircle, Check, Copy, Leaf, Flame, Clock3, Star } from 'lucide-react'
import { api } from '../services/api'
import { allergens, cuisines, diets, type Dish } from '../types'
import { price } from '../utils/format'
export function useLoad<T>(path: string, interval = 0) {
  const [v, set] = useState<{ data?: T; error?: string; path: string }>({ path: '' })
  const [rev, update] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let timer: number
    async function read() {
      try {
        const data = await api<T>(path, undefined, 'GET', controller.signal)
        if (!controller.signal.aborted) set({ data, path })
      } catch (e) {
        if (!controller.signal.aborted) set({ error: (e as Error).message, path })
      }
      if (interval && !controller.signal.aborted) timer = window.setTimeout(read, interval)
    }
    void read()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [path, interval, rev])
  return {
    data: v.path === path ? v.data : undefined,
    error: v.path === path ? v.error : undefined,
    reload: () => update((x) => x + 1),
  }
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function run(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run, setError }
}
export function Notice({ error }: { error?: string }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null
}
export function Loading({ error }: { error?: string }) {
  return error ? (
    <Notice error={error} />
  ) : (
    <div role="status" className="row muted p-5">
      <LoaderCircle className="animate-spin" /> Loading…
    </div>
  )
}
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, set] = useState('')
  return (
    <button
      type="button"
      className="icon"
      aria-label={'Copy ' + label}
      title={state || 'Copy ' + label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set('Copied')
        } catch {
          set('Select to copy')
        }
        setTimeout(() => set(''), 2000)
      }}
    >
      <span className="sr-only" role="status">
        {state}
      </span>
      {state === 'Copied' ? <Check /> : state ? <span aria-live="polite">!</span> : <Copy />}
    </button>
  )
}
export function DietOptions() {
  return Object.entries(diets).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))
}
export function Allergies({
  selected = [],
  onChange,
}: {
  selected?: string[]
  onChange?: (v: string[]) => void
}) {
  return (
    <div className="flex gap-2 flex-wrap">
      {allergens.map((a) => (
        <label key={a} className="chip">
          <input
            type="checkbox"
            name="allergens"
            value={a}
            defaultChecked={!onChange ? selected.includes(a) : undefined}
            checked={onChange ? selected.includes(a) : undefined}
            onChange={
              onChange
                ? (e) => onChange(e.target.checked ? [...selected, a] : selected.filter((x) => x !== a))
                : undefined
            }
          />
          {a.replace('_', ' ')}
        </label>
      ))}
    </div>
  )
}
export function Photo({ cuisine }: { cuisine: string }) {
  const index = cuisines.indexOf(cuisine)
  if (index < 0) return null
  return (
    <div className="photo" role="img" aria-label={'Illustrative ' + cuisine + ' cuisine'}>
      <span>
        <img
          loading="lazy"
          src="/cuisines.jpg"
          alt=""
          style={{ left: -(index % 2) * 100 + '%', top: -Math.floor(index / 2) * 100 + '%' }}
        />
      </span>
    </div>
  )
}
export function DishCard({ dish: d, children }: { dish: Dish; children?: ReactNode }) {
  return (
    <article className="panel dish stack">
      <Photo cuisine={d.cuisine} />
      <div className="between">
        <span className="tag">
          {d.veg_type === 'veg' && <Leaf />}
          {d.veg_type}
          {d.jain_friendly ? ' · Jain' : ''}
        </span>
        <span className="row">
          <Star className="accent" fill="currentColor" />
          {d.rating}
        </span>
      </div>
      <div>
        <h3>{d.name}</h3>
        <small>
          {d.restaurant_name} · {d.id}
        </small>
      </div>
      <div className="row flex-wrap text-sm">
        <span className="row">
          <Clock3 />
          {d.eta_minutes} min incl. {d.prep_minutes} prep
        </span>
        <span className="row">
          <Flame className="accent" />
          {d.spice_level}/5
        </span>
      </div>
      <small>Declared allergens · {d.allergens.join(', ').replaceAll('_', ' ') || 'None listed'}</small>
      <div className="between mt-auto">
        <strong>{price(d.price)}</strong>
        {children}
      </div>
    </article>
  )
}
