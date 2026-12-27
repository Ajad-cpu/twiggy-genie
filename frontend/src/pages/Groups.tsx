import { useEffect, useState } from 'react'
import { api } from '../services/api'

export function Groups() {
  const [groups, setGroups] = useState<Array<{ id: string }>>([])
  const [created, setCreated] = useState<{ id: string; invitation: string }>()
  useEffect(() => { void api<Array<{ id: string }>>('/api/groups').then(setGroups).catch(() => setGroups([])) }, [])
  async function create() {
    setCreated(await api('/api/groups', {}, 'POST'))
  }
  return (
    <main className="page narrow">
      <h1>Group orders</h1>
      <button className="primary" onClick={() => void create()}>Create group order</button>
      {created && <div className="panel"><p>Invitation: <code>{created.invitation}</code></p></div>}
      {groups.length ? <ul>{groups.map((group) => <li key={group.id}>{group.id}</li>)}</ul> : <p>No group orders yet.</p>}
    </main>
  )
}
