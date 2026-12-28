import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Minus, Plus, UsersRound, Trash2 } from 'lucide-react'
import { api } from '../services/api'
import { DishCard, CopyButton, Loading, Notice, useAction, useLoad } from '../components/Common'
import { price } from '../utils/format'
import type { Dish } from '../types'
import { when } from './Orders'

type Summary = { id: string; createdAt: string; closedAt?: string; owner: { displayName: string } }
type Line = {
  id: string
  dish_id: string
  quantity: number
  price: number
  shared: boolean
  name: string
  restaurant_name: string
}
type Group = {
  id: string
  version: number
  createdAt: string
  host: boolean
  closed: boolean
  expiresAt: string
  orderId?: string
  total: number
  members: { number: number; me: boolean; host: boolean; name: string; items: Line[]; spent: number }[]
}
type Selection = { dishes: Dish[]; total_dishes: number; city: string }
type Invite = { id: string; invitation: string }
function GroupList() {
  const nav = useNavigate(),
    groups = useLoad<Summary[]>('/api/groups', 5000)
  const { busy, run, error } = useAction()
  const [joinError, fail] = useState('')
  const joining = useRef<Promise<{ id: string }> | null>(null)
  useEffect(() => {
    const invitation = sessionStorage.getItem('twiggy.invite')
    if (invitation) {
      sessionStorage.removeItem('twiggy.invite')
      if (invitation === 'invalid') {
        fail('This invitation is invalid. Ask the host for a new link.')
        return
      }
      joining.current = api('/api/groups/join', { invitation })
    }
    let live = true
    void joining.current
      ?.then(({ id }) => {
        if (live) nav('/groups/' + id, { replace: true })
      })
      .catch((e) => {
        if (live) fail(e.message + ' Ask the host for a new invitation.')
      })
    return () => {
      live = false
    }
  }, [nav])
  return (
    <main className="page narrow">
      <div className="between flex-wrap">
        <h1>Group orders</h1>
        <button
          disabled={busy}
          className="primary"
          onClick={() =>
            run(async () => {
              const result = await api<Invite>('/api/groups', {})
              sessionStorage.setItem('twiggy.created.' + result.id, result.invitation)
              nav('/groups/' + result.id)
            })
          }
        >
          <Plus />
          Create group order
        </button>
      </div>
      <Notice error={joinError || error} />
      <p>
        Invite others to pick dishes from one restaurant. Only the host can check out. Your personal cart
        stays separate.
      </p>
      {!groups.data ? (
        <Loading error={groups.error} />
      ) : groups.data.length ? (
        groups.data.map((g) => (
          <Link className="panel between" key={g.id} to={'/groups/' + g.id}>
            <div>
              <h3>{g.owner.displayName}’s table</h3>
              <small>{when(g.createdAt)}</small>
            </div>
            <span className="tag">{g.closedAt ? 'Closed' : 'Open'}</span>
          </Link>
        ))
      ) : (
        <p className="muted">No groups yet. Create one or open an invitation link.</p>
      )}
    </main>
  )
}
function Picker({ group, reload }: { group: Group; reload: () => void }) {
  const [q, set] = useState(''),
    [page, move] = useState(1),
    [shared, share] = useState(false)
  const { run, error, busy } = useAction()
  const path = '/api/groups/' + group.id
  const { data, error: loadError } = useLoad<Selection>(
    path + '/menu?q=' + encodeURIComponent(q) + '&page=' + page + '&shared=' + shared + '#' + group.version,
  )
  return (
    <section className="stack">
      <h2>Choose dishes</h2>
      <div className="between flex-wrap">
        <label className="flex-1 min-w-52">
          Search group menu
          <input
            type="search"
            value={q}
            maxLength={100}
            onChange={(e) => {
              move(1)
              set(e.target.value)
            }}
          />
        </label>
        <label className="chip">
          <input
            type="checkbox"
            checked={shared}
            onChange={(e) => {
              move(1)
              share(e.target.checked)
            }}
          />
          Share with everyone
        </label>
      </div>
      <small>
        Shared dishes must suit everyone. Each dish counts towards the contributor’s spend. The first choice
        sets the restaurant.
      </small>
      <Notice error={error} />
      {!data ? (
        <Loading error={loadError} />
      ) : (
        <>
          <p>
            {data.city} · {data.total_dishes} options · Cuisine photos are illustrative
          </p>
          {!data.dishes.length && <p>No matching dishes. Try a different search or go back a page.</p>}
          <div className="cards">
            {data.dishes.map((d) => (
              <DishCard key={d.id} dish={d}>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(path + '/items', { dish_id: d.id, quantity: 1, shared })
                      move(1)
                      reload()
                    })
                  }
                >
                  Add to group
                </button>
              </DishCard>
            ))}
          </div>
          <div className="row justify-center">
            <button className="secondary" disabled={page <= 1} onClick={() => move(page - 1)}>
              Previous
            </button>
            {page}
            <button
              className="secondary"
              disabled={page * 6 >= data.total_dishes}
              onClick={() => move(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  )
}
function Table({ id }: { id: string }) {
  const path = '/api/groups/' + id
  const { data: g, error, reload } = useLoad<Group>(path, 4000)
  const { run, error: issue, busy } = useAction()
  const [invite, set] = useState(() => sessionStorage.getItem('twiggy.created.' + id))
  useEffect(() => {
    sessionStorage.removeItem('twiggy.created.' + id)
  }, [id])
  if (!g)
    return (
      <main className="page">
        <Link to="/groups">All groups</Link>
        <Loading error={error} />
      </main>
    )
  const link = location.origin + '/#join=' + invite
  const host = g.members.find((m) => m.host)!
  const restaurant = g.members.flatMap((m) => m.items)[0]?.restaurant_name
  const expired = Date.parse(g.expiresAt) <= Date.now()
  const adjust = (line: Line, n: number) =>
    run(async () => {
      await api(path + '/items/' + line.id, n ? { quantity: n } : undefined, n ? 'PATCH' : 'DELETE')
      reload()
    })
  return (
    <main className="page">
      <Link to="/groups">← Group orders</Link>
      <div className="between flex-wrap">
        <div>
          <h1>{host.name}’s table</h1>
          <small>
            {when(g.createdAt)} · {g.closed ? 'Closed' : 'Live · updates every 4 seconds'}
          </small>
        </div>
        <span className="tag">
          <UsersRound />
          {g.members.length} {g.members.length === 1 ? 'member' : 'members'}
        </span>
      </div>
      <Notice error={issue} />
      {g.host && !g.closed && (
        <div className="panel stack">
          <div className="between flex-wrap">
            <h2>Invite members</h2>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await api<Invite>(path + '/invite', {})
                  set(result.invitation)
                  reload()
                })
              }
            >
              Regenerate invitation
            </button>
          </div>
          {invite && !expired && (
            <div className="row">
              <input readOnly aria-label="Invitation URL" value={link} onFocus={(e) => e.target.select()} />
              <CopyButton label="invitation link" value={link} />
            </div>
          )}
          <small>
            {expired
              ? 'Invitation expired.'
              : invite
                ? 'Expires ' + when(g.expiresAt) + '.'
                : 'Only newly created links can be shown.'}{' '}
            Regenerating invalidates the previous link.
          </small>
        </div>
      )}
      {restaurant && <h2>{restaurant}</h2>}
      <div className="fields members">
        {g.members.map((m) => (
          <section className="panel stack" key={m.number}>
            <div className="between">
              <h3>
                {m.name}
                {m.me ? ' (you)' : ''}
                {m.host ? ' · Host' : ''}
              </h3>
              <strong>{price(m.spent)}</strong>
            </div>
            {!m.items.length && <small>No dishes added yet</small>}
            {m.items.map((i) => (
              <div className="stack bill" key={i.id}>
                <div className="between">
                  <span>
                    {i.quantity} × {i.name}
                    {i.shared ? ' · Shared' : ''}
                  </span>
                  <b>{price(i.price * i.quantity)}</b>
                </div>
                {m.me && !g.closed && (
                  <div className="row">
                    <div className="stepper row">
                      <button
                        aria-label={'Decrease ' + i.name}
                        disabled={busy || i.quantity <= 1}
                        onClick={() => adjust(i, i.quantity - 1)}
                      >
                        <Minus />
                      </button>
                      <strong>{i.quantity}</strong>
                      <button
                        aria-label={'Increase ' + i.name}
                        disabled={busy || i.quantity >= 99}
                        onClick={() => adjust(i, i.quantity + 1)}
                      >
                        <Plus />
                      </button>
                    </div>
                    <button
                      className="icon"
                      aria-label={'Remove ' + i.name}
                      disabled={busy}
                      onClick={() => adjust(i, 0)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="between flex-wrap panel">
        <h2>Group total {price(g.total)}</h2>
        {g.closed ? (
          g.host && g.orderId ? (
            <Link to={'/orders/' + g.orderId}>Track group order →</Link>
          ) : (
            <span>{g.orderId ? 'Ordered' : 'Closed'}</span>
          )
        ) : g.host ? (
          <div className="row flex-wrap">
            <button
              disabled={busy}
              className="plain"
              onClick={() => {
                if (confirm('Close this group without ordering?'))
                  void run(async () => {
                    await api(path + '/close', {})
                    reload()
                  })
              }}
            >
              Close group
            </button>
            {g.total > 0 && (
              <Link className="primary" to={'/checkout?group=' + id}>
                Review group order
              </Link>
            )}
          </div>
        ) : (
          <small>The host will review and confirm.</small>
        )}
      </div>
      {!g.closed && <Picker group={g} reload={reload} />}
    </main>
  )
}
export function Groups() {
  const { id } = useParams()
  return id ? <Table id={id} /> : <GroupList />
}
