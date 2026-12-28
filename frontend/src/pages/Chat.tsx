import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  History,
  Plus,
  ShoppingBag,
  Sparkles,
  X,
  CheckCircle2,
  LoaderCircle,
  AlertCircle,
  Send,
} from 'lucide-react'
import { api, stream, sync } from '../services/api'
import { useSession } from '../store/session'
import type { Cart, Order, Update } from '../types'
import { CartPanel, Deadline } from '../components/Cart'
import { Photo, Loading, Notice, useLoad } from '../components/Common'
import { Voice } from '../components/Voice'
import { Tracking } from './Orders'
import { price } from '../utils/format'

type Event = { event: string; data: Update }
type Message = { role: 'assistant' | 'user'; content: string; events?: Event[] }
type Thread = { id: string; messages: { content: string }[] }
const provider = (p?: string) =>
  p === 'nvidia'
    ? 'NVIDIA NIM'
    : p === 'rules-after-nim-error'
      ? 'Rules fallback (NIM unavailable)'
      : p === 'rules'
        ? 'Rules fallback'
        : ''
function Tools({ events }: { events: Event[] }) {
  const calls: { tool: string; status: string; durationMs?: number; code?: string }[] = []
  for (const { event, data } of events) {
    if (!data.tool) continue
    if (event === 'tool.started') calls.push({ tool: data.tool, status: 'Starting' })
    else if (event === 'tool.completed' || event === 'tool.error') {
      const active = calls.find((c) => c.tool === data.tool && c.status === 'Starting')
      if (active)
        Object.assign(active, {
          status: event === 'tool.completed' ? 'Completed' : 'Failed',
          durationMs: data.durationMs,
          code: data.code,
        })
    }
  }
  if (!calls.length) return null
  const current = calls.at(-1)!
  return (
    <details className="tools">
      <summary>
        {calls.length} tool {calls.length === 1 ? 'call' : 'calls'} · {current.status}{' '}
        {current.tool.replaceAll('_', ' ')}
      </summary>
      <ol>
        {calls.map((c, i) => (
          <li className="row flex-wrap" key={i}>
            {c.status === 'Starting' ? (
              <LoaderCircle className="animate-spin" />
            ) : c.code ? (
              <AlertCircle />
            ) : (
              <CheckCircle2 />
            )}
            <code>{c.tool}</code> {c.status === 'Starting' ? c.status : 'Started → ' + c.status}{' '}
            {c.durationMs !== undefined && c.durationMs + ' ms'} {c.code}
          </li>
        ))}
      </ol>
    </details>
  )
}
function Bubble({
  line,
  latest,
  send,
  busy,
}: {
  line: Message
  latest: boolean
  send: (msg: string) => void
  busy: boolean
}) {
  const events = line.events ?? []
  const usage = events.find((e) => e.event === 'usage')?.data
  const order = events.find((e) => ['order.placed', 'order.status.changed'].includes(e.event))?.data
  const suggestions = events.find((e) => e.event === 'recommendations')?.data
  const error = events.find((e) => e.event === 'assistant.error')?.data
  if (line.role === 'user')
    return <p className="user-message">{line.content}</p>
  return (
    <section className="answer stack">
      <strong className="row">
        <Sparkles />
        Genie{' '}
        <small>
          {provider(usage?.provider)}
          {usage?.tokens != null && ' · ' + usage.tokens + ' tokens'}
        </small>
      </strong>
      <Tools events={events} />
      {line.content ? (
        <p className="whitespace-pre-wrap">
          {suggestions?.dishes?.length && line.content.endsWith('Which one should I add?')
            ? 'Which one should I add?'
            : line.content}
        </p>
      ) : busy && latest ? (
        <span role="status" className="row muted">
          <LoaderCircle className="animate-spin" />
          Checking…
        </span>
      ) : null}
      {error && <Notice error={error.code?.replaceAll('_', ' ')} />}
      {!!suggestions?.dishes?.length && (
        <div className="suggestions">
          {suggestions.dishes.map((d) => (
            <article className="panel dish recommendation" key={d.id}>
              <Photo cuisine={d.cuisine} />
              <div>
                <h3>{d.name}</h3>
                <small>
                  {d.restaurant_name} · {d.id}
                </small>
              </div>
              <div className="between">
                <strong>{price(d.price)}</strong>
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() => send('Add ' + (suggestions.count ?? 1) + ' ' + d.id)}
                >
                  Add {suggestions.count ?? 1}
                </button>
              </div>
              <small>
                {d.veg_type}
                {d.jain_friendly ? ' · Jain' : ''} · {d.eta_minutes} min · Spice {d.spice_level}/5 ·{' '}
                {d.allergens.length
                  ? 'Contains ' + d.allergens.join(', ').replaceAll('_', ' ')
                  : 'No declared allergens'}
              </small>
            </article>
          ))}
        </div>
      )}
      {order?.order_id &&
        (latest ? (
          <Tracking compact id={order.order_id} />
        ) : (
          <Link to={'/orders/' + order.order_id}>View order →</Link>
        ))}
    </section>
  )
}

export function Chat() {
  const { id } = useParams()
  const conversation = useRef(id)
  const { state } = useLocation()
  const [input, setInput] = useState<string>(state?.draft ?? '')
  const [query, setQuery] = useState('')
  const [lines, setLines] = useState<Message[]>([])
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(!!id)
  const [error, fail] = useState(''),
    [drawer, show] = useState<'history' | 'cart'>()
  const [recording, record] = useState(false),
    [spoken, speak] = useState(false)
  const canSpeak = useRef(false)
  const [pending, review] = useState<Update>()
  const [mode, setMode] = useState('')
  const { cart, profile, setCart } = useSession()
  const threads = useLoad<Thread[]>('/api/conversations')
  const recent = useLoad<{ orders: Order[] }>('/api/orders', 15000)
  const config = useLoad<{ nimConfigured: boolean }>('/api/config')
  const pane = useRef<HTMLDivElement>(null),
    modal = useRef<HTMLDialogElement>(null)
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    if (id)
      void api<{ messages: Message[]; state: string }>(
        '/api/conversations/' + id,
        undefined,
        'GET',
        controller.signal,
      )
        .then((t) => {
          if (controller.signal.aborted) return
          setLines(t.messages)
          const last = t.messages.at(-1)?.events
          setMode(provider(last?.find((e) => e.event === 'usage')?.data.provider))
          if (['HIGH_VALUE_APPROVAL', 'WAITING_FOR_CONFIRMATION'].includes(t.state))
            review(last?.find((e) => e.event === 'confirmation.required')?.data)
          setLoading(false)
        })
        .catch((e) => {
          if (!controller.signal.aborted) fail(e.message)
        })
    return () => {
      controller.abort()
      active.current?.abort()
      window.speechSynthesis?.cancel()
    }
  }, [id])
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = pane.current.scrollHeight
  }, [lines, pending])
  useEffect(() => {
    if (drawer) modal.current?.showModal()
    else modal.current?.close()
  }, [drawer])
  async function send(text: string) {
    if (!text.trim() || busy || loading || recording) return
    const controller = new AbortController()
    active.current = controller
    show(undefined)
    fail('')
    review(undefined)
    setInput('')
    setBusy(true)
    const prefix: Message[] = [...lines, { role: 'user', content: text.trim() }]
    const events: Event[] = []
    let answer = '',
      complete = false,
      updated = false
    const render = () => setLines([...prefix, { role: 'assistant', content: answer, events: [...events] }])
    render()
    try {
      await stream(
        '/api/chat',
        { conversation_id: conversation.current, message: text.trim() },
        (event, data) => {
          switch (event) {
            case 'conversation':
              conversation.current = data.conversation_id
              break
            case 'message.delta':
              answer += data.text ?? ''
              break
            case 'cart.updated':
              if (data.cart_version !== undefined) {
                setCart(data as Cart)
                updated = true
              }
              break
            case 'done':
              complete = true
              break
            default:
              if (event === 'usage') setMode(provider(data.provider))
              if (event === 'confirmation.required') review(data)
              if (event === 'order.placed') review(undefined)
              if (event === 'assistant.error') review(undefined)
              events.push({ event, data })
          }
          render()
        },
        controller.signal,
      )
      if (controller.signal.aborted) return
      if (!complete) throw Error('Response interrupted. Check your cart and orders before retrying.')
      if (canSpeak.current && answer && window.speechSynthesis) {
        const voice = new SpeechSynthesisUtterance(answer)
        voice.lang = 'en-IN'
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(voice)
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        review(undefined)
        fail((e as Error).message)
      }
    } finally {
      if (!controller.signal.aborted) {
        if (!updated || !complete) await sync().catch(() => fail('Refresh to check the latest cart.'))
        threads.reload()
        recent.reload()
        setBusy(false)
      }
    }
  }
  const sidebar = (
    <div className="stack history">
      <Link className="primary" to="/chat">
        <Plus /> New conversation
      </Link>
      <label>
        Conversations
        <input
          type="search"
          placeholder="Search chats"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {!threads.data ? (
        <Loading error={threads.error} />
      ) : (
        <div className="thread-list">
          {threads.data
            .filter((t) => t.messages[0]?.content.toLowerCase().includes(query.toLowerCase()))
            .map((t) => (
              <Link
                key={t.id}
                aria-current={conversation.current === t.id ? 'page' : undefined}
                to={'/chat/' + t.id}
              >
                {t.messages[0].content}
              </Link>
            ))}
          {!threads.data.length && <small>Your chats will appear here.</small>}
        </div>
      )}
      <h3>Recent orders</h3>
      <Notice error={recent.error} />
      {recent.data?.orders.slice(0, 3).map((o) => (
        <Link key={o.order_id} to={'/orders/' + o.order_id}>
          {o.restaurant_name}
          <small className="block">
            {price(o.total)} · {o.status.replaceAll('_', ' ')}
          </small>
        </Link>
      ))}
      {recent.data && !recent.data.orders.length && <small>No orders yet</small>}
    </div>
  )
  const basket = <CartPanel compact review={() => void send('Preview order')} />
  const confirm = pending?.high_value ? 'approve high value ' + pending.total : 'confirm order'
  return (
    <main className="page chat">
      <aside className="panel chat-side">{sidebar}</aside>
      <section className="panel conversation">
        <div className="between chat-head">
          <button className="icon history-trigger" aria-label="Chat history" onClick={() => show('history')}>
            <History />
          </button>
          <strong className="row">
            <Sparkles className="accent" />
            Genie
          </strong>
          <small>
            {mode || (config.data?.nimConfigured ? 'NIM configured' : config.data ? 'Rules fallback' : '')}
          </small>
          <button className="icon cart-trigger" aria-label="Open chat cart" onClick={() => show('cart')}>
            <ShoppingBag />
          </button>
        </div>
        <div ref={pane} className="messages" aria-live="polite">
          {loading && !error ? (
            <Loading />
          ) : (
            !lines.length &&
            !error && (
              <div className="stack greeting">
                <p className="eyebrow">
                  {profile?.city} · {profile?.diet}
                </p>
                <h1>What are you craving?</h1>
                <p className="muted">Tell me your budget, delivery time or dietary needs.</p>
                <div className="row flex-wrap">
                  {['Find a dosa', 'Order something spicy under 300', 'Show my cart'].map((s) => (
                    <button key={s} className="chip" onClick={() => send(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )
          )}
          {lines.map((line, i) => (
            <Bubble line={line} key={i} busy={busy} latest={i === lines.length - 1} send={send} />
          ))}
          <Notice error={error} />
        </div>
        <div className="composer stack">
          {pending && pending.version === cart.cart_version && !busy && (
            <div className="between flex-wrap">
              <div>
                <strong>{price(pending.total!)}</strong>{' '}
                {pending.expires_at && <Deadline at={pending.expires_at} />}
              </div>
              <button className="primary capitalize" disabled={recording} onClick={() => send(confirm)}>
                {confirm}
              </button>
            </div>
          )}
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              void send(input)
            }}
          >
            <input
              aria-label="Message Genie"
              value={input}
              readOnly={recording}
              placeholder="Ask Genie…"
              maxLength={1500}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              className="primary"
              aria-label="Send"
              disabled={recording || busy || loading || !input.trim()}
            >
              <Send />
              <span>Send</span>
            </button>
          </form>
          <Voice
            input={input}
            onText={setInput}
            recording={recording}
            record={record}
            spoken={spoken}
            speak={(value) => {
              canSpeak.current = value
              speak(value)
            }}
          />
        </div>
      </section>
      <div className="chat-cart">{basket}</div>
      <dialog
        ref={modal}
        className="panel"
        onClose={() => show(undefined)}
        aria-label={drawer === 'history' ? 'Conversations' : 'Cart'}
      >
        <button className="icon ml-auto" aria-label="Close drawer" onClick={() => show(undefined)}>
          <X />
        </button>
        {drawer === 'history' ? sidebar : drawer === 'cart' ? basket : null}
      </dialog>
    </main>
  )
}
