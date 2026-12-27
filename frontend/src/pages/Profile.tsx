import { useState } from 'react'
import { api, sync } from '../services/api'
import { useSession } from '../store/session'

export function ProfilePage() {
  const profile = useSession((s) => s.profile)
  const [message, setMessage] = useState('')
  if (!profile) return <main className="page"><p>Loading profile…</p></main>
  return (
    <main className="page narrow">
      <h1>Profile</h1>
      <form className="stack panel" onSubmit={async (event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        await api('/api/profile', { displayName: form.get('displayName'), city: form.get('city'), budget: Number(form.get('budget')) }, 'PATCH')
        await sync()
        setMessage('Profile saved.')
      }}>
        <label>Display name<input name="displayName" defaultValue={profile.displayName ?? ''} required /></label>
        <label>City<input name="city" defaultValue={profile.city} required /></label>
        <label>Default budget (₹)<input name="budget" type="number" min="1" defaultValue={profile.budget ?? ''} /></label>
        <button className="primary">Save profile</button>
        {message && <p role="status">{message}</p>}
      </form>
    </main>
  )
}

export function Addresses() {
  const [message, setMessage] = useState('')
  return (
    <main className="page narrow">
      <h1>Addresses</h1>
      <form className="stack panel" onSubmit={async (event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        await api('/api/addresses', { label: form.get('label'), address: form.get('address'), city: form.get('city'), lat: Number(form.get('lat')), lng: Number(form.get('lng')) }, 'POST')
        setMessage('Address saved.')
      }}>
        <label>Label<input name="label" required /></label>
        <label>Address<input name="address" required /></label>
        <label>City<input name="city" required /></label>
        <div className="pair"><label>Latitude<input name="lat" type="number" step="any" required /></label><label>Longitude<input name="lng" type="number" step="any" required /></label></div>
        <button className="primary">Add address</button>
        {message && <p role="status">{message}</p>}
      </form>
    </main>
  )
}

export function Preferences() {
  return <main className="page narrow"><h1>Preferences</h1><p>Preference memory is available after delivered orders. Use Genie to request “order my usual”.</p></main>
}
