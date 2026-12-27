import { Link } from 'react-router-dom'

export function Integrations() {
  return (
    <main className="page narrow">
      <h1>MCP integrations</h1>
      <div className="panel stack">
        <p>Endpoint: <code>/mcp</code></p>
        <p>Transport: Streamable HTTP</p>
        <p>Authenticate MCP requests with a Bearer token. This UI does not expose your login token.</p>
      </div>
    </main>
  )
}

export function Report() {
  return (
    <main className="page narrow">
      <h1>Engineering report</h1>
      <p>Verified project reports are maintained in the repository evaluation files.</p>
      <Link className="secondary" to="/status">View system status</Link>
    </main>
  )
}
