import { useEffect, useRef, useState } from 'react'
import { api, stream } from '../services/api'
import { useSession } from '../store/session'
import type { Cart, Profile } from '../types'
import { CartPanel } from '../components/Cart'
export function Chat() {
  const [profile, setProfile] = useState<Profile>()
  const [input, setInput] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [trace, setTrace] = useState('')
  const [confirm, setConfirm] = useState('')
  const [order, setOrder] = useState('')
  const [status, setStatus] = useState('')
  const id = useRef<string | undefined>(undefined)
  const end = useRef<HTMLDivElement>(null)
  const setCart = useSession((s) => s.setCart)
  useEffect(() => {
    void Promise.all([
      api<Profile>('/api/profile').then(setProfile),
      api<Cart>('/api/cart').then(setCart),
    ]).catch(() => setTrace('Unable to load your profile or cart.'))
  }, [setCart])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [lines])
  useEffect(() => {
    if (!order) return
    const abort = new AbortController()
    void stream(
      '/api/orders/' + order + '/events',
      undefined,
      (_, data) => {
        if (data.status) setStatus(data.status)
      },
      abort.signal,
    ).catch(() => {
      if (!abort.signal.aborted) setStatus('Check order history for updates')
    })
    return () => abort.abort()
  }, [order])
  async function send(text: string) {
    if (!text.trim() || busy) return
    setInput('')
    setBusy(true)
    setConfirm('')
    setTrace('')
    setLines((prev) => [...prev, text, ''])
    const append = (s: string) => setLines((prev) => [...prev.slice(0, -1), prev.at(-1) + s])
    try {
      await stream('/api/chat', { conversation_id: id.current, message: text }, (event, data) => {
        if (data.conversation_id) id.current = data.conversation_id
        if (event === 'message.delta' && data.text) append(data.text)
        if (event === 'cart.updated') setCart(data as Cart)
        if (event === 'confirmation.required')
          setConfirm(data.high_value ? 'approve high value ' + data.total : 'confirm order')
        if (event === 'order.placed' && data.order_id) setOrder(data.order_id)
        if (data.label) setTrace(data.label)
      })
    } catch (e) {
      append((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="grid gap-6 md:grid-cols-[1fr_310px] py-10">
      <section className="panel min-w-0">
        <p className="eyebrow">{profile ? profile.city + ' · ' + profile.diet : 'Twiggy Genie'}</p>
        <div className="max-h-[52vh] overflow-y-auto pt-5" aria-live="polite">
          {!lines.length && (
            <>
              <h1 className="text-4xl">What are you craving?</h1>
              <p className="muted mt-3">Start with a dish or tell me your budget and delivery time.</p>
              <div className="flex flex-wrap gap-2 my-6">
                {['Find a dosa', 'Order something spicy under 300', 'Show my cart'].map((x) => (
                  <button key={x} onClick={() => send(x)} className="chip">
                    {x}
                  </button>
                ))}
              </div>
            </>
          )}
          {lines.map((line, i) => (
            <p
              key={i}
              className={
                'mb-3 whitespace-pre-wrap break-words px-4 py-3 rounded-2xl ' +
                (i % 2 ? 'bg-stone-100' : 'ml-auto w-fit bg-lime-100')
              }
            >
              {line || 'Checking…'}
            </p>
          ))}
          <div ref={end} />
        </div>
        {trace && <p className="text-xs text-stone-500 py-2">{trace}</p>}
        {confirm && !busy && (
          <button className="chip mb-2 capitalize" onClick={() => send(confirm)}>
            {confirm}
          </button>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void send(input)
          }}
        >
          <input
            aria-label="Message Genie"
            className="min-w-0"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie…"
            maxLength={1500}
          />
          <button disabled={busy || !input.trim()} className="primary">
            Send
          </button>
        </form>
      </section>
      <div>
        <CartPanel />
        {status && <p className="sample mt-4">Order · {status.replaceAll('_', ' ')}</p>}
      </div>
    </main>
  )
}
