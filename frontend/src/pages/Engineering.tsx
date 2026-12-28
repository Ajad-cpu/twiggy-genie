import { useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, Unplug } from 'lucide-react'
import { api, base } from '../services/api'
import { CopyButton, Loading, Notice, useAction, useLoad } from '../components/Common'
import { when } from './Orders'

type Access = {
  tools: string[]
  canIssue: boolean
  keys: { id: string; label: string; scope: string; expiresAt: string }[]
}
export function Integrations() {
  const endpoint = new URL('/mcp', base || (import.meta.env.DEV ? 'http://127.0.0.1:4000' : location.origin))
    .href
  const { data, error, reload } = useLoad<Access>('/api/integrations')
  const action = useAction()
  const [key, set] = useState('')
  return (
    <main className="page narrow">
      <h1>MCP integrations</h1>
      <div className="panel stack">
        <h2>Streamable HTTP</h2>
        <div className="between">
          <code>{endpoint}</code>
          <CopyButton label="endpoint" value={endpoint} />
        </div>
        <details>
          <summary>Connect an external assistant</summary>
          <div className="stack mt-4">
            <p>
              In MCP Inspector, choose Streamable HTTP, paste the endpoint and add an Authorization header
              with Bearer followed by a space and your scoped credential. Connect and list tools. Start with a
              read-only key.
            </p>
            <p>
              For remote clients with environment substitution, keep the credential in a private secret store.
              Adapt the header syntax to your client.
            </p>
            <pre>
              {JSON.stringify(
                {
                  mcpServers: {
                    twiggy: {
                      type: 'http',
                      url: endpoint,
                      headers: { Authorization: 'Bearer ${TWIGGY_TOKEN}' },
                    },
                  },
                },
                null,
                2,
              )}
            </pre>
            <p>With the TypeScript SDK, use a StreamableHTTPClientTransport and set the request header.</p>
            <pre>
              {'new StreamableHTTPClientTransport(new URL("' +
                endpoint +
                '"), {\n  requestInit: {headers: {Authorization: "Bearer " + process.env.TWIGGY_TOKEN}}\n})'}
            </pre>
          </div>
        </details>
      </div>
      {!data ? (
        <Loading error={error} />
      ) : (
        <>
          <section className="panel stack">
            <h2>Personal credentials</h2>
            {!data.canIssue ? (
              <p>
                Demo and evaluation accounts cannot issue personal credentials. Sign out and register a
                regular account to create one.
              </p>
            ) : (
              <>
                <p>
                  Read-only keys can inspect your profile, cart and orders. Ordering keys can also edit the
                  cart, preview, place and cancel simulated orders. Only connect trusted clients that ask
                  before checkout.
                </p>
                {key ? (
                  <div className="stack success">
                    <strong>Copy your credential now. It will only be shown once.</strong>
                    <div className="between">
                      <code>{key}</code>
                      <CopyButton value={key} label="credential" />
                    </div>
                    <button className="secondary" onClick={() => set('')}>
                      Done
                    </button>
                  </div>
                ) : (
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const body = Object.fromEntries(new FormData(e.currentTarget))
                      void action.run(async () => {
                        set((await api<{ token: string }>('/api/integrations', body)).token)
                        reload()
                      })
                    }}
                  >
                    <div className="pair">
                      <label>
                        Key label
                        <input required maxLength={48} name="label" />
                      </label>
                      <label>
                        Permission
                        <select name="scope">
                          <option value="read">Read only</option>
                          <option value="order">Ordering</option>
                        </select>
                      </label>
                    </div>
                    <button disabled={action.busy} className="primary">
                      <KeyRound />
                      Generate 30-day credential
                    </button>
                  </form>
                )}
                <Notice error={action.error} />
                {data.keys.map((k) => (
                  <div className="between flex-wrap bill" key={k.id}>
                    <div>
                      <strong>{k.label}</strong>
                      <p>{k.scope === 'read' ? 'Read only' : 'Ordering'}</p>
                      <small>Expires {when(k.expiresAt)}</small>
                    </div>
                    <button
                      className="secondary"
                      disabled={action.busy}
                      onClick={() => {
                        if (confirm('Revoke this credential?'))
                          void action.run(async () => {
                            await api('/api/integrations/' + k.id, undefined, 'DELETE')
                            set('')
                            reload()
                          })
                      }}
                    >
                      <Unplug />
                      Revoke
                    </button>
                  </div>
                ))}
              </>
            )}
          </section>
          <section className="panel stack">
            <h2>Available tools ({data.tools.length})</h2>
            <div className="row flex-wrap">
              {data.tools.map((tool) => (
                <code key={tool} className="tag">
                  {tool}
                </code>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  )
}
type ReportData = {
  generatedAt: string
  summary: {
    cases: number
    success: number
    rate: number
    violations: number
    meanToolCalls: number
    meanLatencyMs: number
    p95LatencyMs: number
    providers: string[]
    tokens: number | null
    cost: number | null
  }
  cases: {
    id: number
    request: string
    detail: string
    success: boolean
    limited: boolean
    violations: number
    ms: number
    calls: number
    provider: string
    tokens: number | null
  }[]
}
const label = (p: string) =>
  p === 'nvidia'
    ? 'NVIDIA NIM'
    : p === 'rules'
      ? 'Rules fallback'
      : p === 'rules-after-nim-error'
        ? 'Rules after NIM error'
        : 'Unavailable'
export function Report() {
  const { data, error } = useLoad<ReportData>('/api/evaluation')
  const [failed, filter] = useState(false)
  if (!data)
    return (
      <main className="page">
        <Loading error={error} />
      </main>
    )
  const { summary: s, cases } = data
  const limited = cases.filter((c) => c.limited).length
  return (
    <main className="page">
      <div className="between flex-wrap">
        <h1>Engineering report</h1>
        <Link to="/status">System status →</Link>
      </div>
      <p>
        {when(data.generatedAt)} · {s.providers.map(label).join(', ')}
      </p>
      <dl className="metrics">
        {[
          ['Strict success', s.rate + '%'],
          ['Intents', s.cases],
          ['Passed', s.success],
          ['Failed', s.cases - s.success],
          ['Violations', s.violations],
          ['Mean tool calls', s.meanToolCalls],
          ['Mean latency', s.meanLatencyMs + ' ms'],
          ['P95 latency', s.p95LatencyMs + ' ms'],
          ['Model tokens', s.tokens ?? 'Unavailable'],
          ['Cost', s.cost ?? 'Unavailable'],
        ].map(([title, value]) => (
          <div key={title} className="panel">
            <dt className="muted">{title}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p>
        {limited} failed cases were limited by the catalogue with no order or detected violation.
        Substitutions and unanswered requests count against strict success.
      </p>
      <div className="between flex-wrap">
        <h2>Evaluation cases</h2>
        <label className="chip">
          <input type="checkbox" checked={failed} onChange={(e) => filter(e.target.checked)} />
          Failed only
        </label>
      </div>
      <div className="panel stack">
        {cases
          .filter((c) => !failed || !c.success)
          .map((c) => (
            <article key={c.id} className="case">
              <span className="muted">#{c.id}</span>
              <div>
                <strong>{c.request}</strong>
                <p className="muted">{c.detail}</p>
              </div>
              <small>
                {c.calls} calls · {c.ms} ms
                <br />
                {label(c.provider)}
                {c.tokens != null && ' · ' + c.tokens + ' tokens'}
                {c.violations > 0 && ' · ' + c.violations + ' violations'}
              </small>
              <span className={'tag ' + (!c.success ? 'limited' : '')}>
                {c.success ? 'Passed' : c.limited ? 'Catalogue limit' : 'Failed'}
              </span>
            </article>
          ))}
      </div>
    </main>
  )
}
