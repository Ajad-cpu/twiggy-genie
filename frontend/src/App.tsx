import { Component, useEffect, useState, type ReactNode } from 'react'
import { Routes, Route, Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ShoppingBag,
  MapPin,
  Menu,
  X,
  LogOut,
  Compass,
  Sparkles,
  ReceiptText,
  UsersRound,
  UserRound,
  Heart,
  Plug,
  ChartColumn,
} from 'lucide-react'
import { useSession } from './store/session'
import { api, sync } from './services/api'
import { useConnection } from './hooks/useConnection'
import { Welcome } from './pages/Welcome'
import { Chat } from './pages/Chat'
import { Discover, MenuPage } from './pages/Discover'
import { CartPage, Checkout } from './components/Cart'
import { Orders, Track } from './pages/Orders'
import { ProfilePage, Addresses, Preferences } from './pages/Profile'
import { Groups } from './pages/Groups'
import { Integrations, Report } from './pages/Engineering'
import { Loading } from './components/Common'
const links = [
  ['/discover', 'Discover', Compass],
  ['/chat', 'Genie', Sparkles],
  ['/orders', 'Orders', ReceiptText],
  ['/groups', 'Groups', UsersRound],
  ['/profile', 'Profile', UserRound],
  ['/addresses', 'Addresses', MapPin],
  ['/preferences', 'Preferences', Heart],
  ['/mcp', 'MCP integrations', Plug],
  ['/report', 'Engineering report', ChartColumn],
] as const
class Boundary extends Component<{ children: ReactNode }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <main className="page">
        <h1>We couldn’t open this page.</h1>
        <a className="primary" href="/">
          Return home
        </a>
      </main>
    ) : (
      this.props.children
    )
  }
}
function Private() {
  const profile = useSession((s) => s.profile)
  const locationKey = useLocation().key
  const [error, set] = useState('')
  useEffect(() => {
    void sync().catch((e) => set(e.message))
  }, [])
  if (!profile)
    return (
      <main className="page">
        <Loading error={error} />
        {error && (
          <button className="secondary" onClick={() => location.reload()}>
            Retry
          </button>
        )}
      </main>
    )
  return (
    <Routes>
      <Route path="/discover" element={<Discover />} />
      <Route path="/restaurants/:id/*" element={<MenuPage />} />
      <Route path="/chat/:id?" element={<Chat key={locationKey} />} />
      <Route path="/cart" element={<CartPage />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/orders/:id/:placed?" element={<Track />} />
      <Route path="/groups/:id?" element={<Groups key={locationKey} />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/preferences" element={<Preferences />} />
      <Route path="/addresses" element={<Addresses />} />
      <Route path="/mcp" element={<Integrations />} />
      <Route path="/report" element={<Report />} />
      <Route path="*" element={<Navigate replace to="/discover" />} />
    </Routes>
  )
}
export default function App() {
  const { auth, cart, profile, setAuth } = useSession(),
    status = useConnection(),
    nav = useNavigate()
  const [open, toggle] = useState(false)
  const { pathname, hash } = useLocation()
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  useEffect(() => {
    toggle(false)
    window.scrollTo(0, 0)
  }, [pathname])
  useEffect(() => {
    if (hash.startsWith('#join=')) {
      sessionStorage.setItem('twiggy.invite', /^#join=[\w-]{43}$/.test(hash) ? hash.slice(6) : 'invalid')
      nav(auth ? '/groups' : '/', { replace: true })
    }
  }, [hash, auth, nav])
  async function logout() {
    try {
      await api('/api/auth/logout', {})
    } finally {
      setAuth()
      nav('/')
    }
  }
  return (
    <div className="shell">
      <header>
        <div className="wrap between">
          <Link className="brand" to="/">
            <img width="43" src="/sprig.svg" alt="" />
            Twiggy <em>Genie</em>
          </Link>
          {auth ? (
            <>
              <nav className="desktop row">
                {links.slice(0, 4).map(([path, title, Icon]) => (
                  <NavLink to={path} key={path}>
                    <Icon />
                    {title}
                  </NavLink>
                ))}
              </nav>
              <div className="row">
                <Link className="desktop row text-sm" to="/addresses">
                  <MapPin />
                  {profile?.city}
                </Link>
                <NavLink className="primary bag" to="/cart" aria-label="Cart">
                  <ShoppingBag />
                  {cart.items.reduce((a, i) => a + i.quantity, 0)}
                </NavLink>
                <button
                  className="icon"
                  aria-expanded={open}
                  aria-label="Navigation"
                  onClick={() => toggle(!open)}
                >
                  {open ? <X /> : <Menu />}
                </button>
              </div>
              {open && (
                <>
                  <button aria-label="Dismiss" className="veil" onClick={() => toggle(false)} />
                  <nav className="panel pop">
                    {links.map(([path, title, Icon]) => (
                      <NavLink key={path} onClick={() => toggle(false)} to={path}>
                        <Icon />
                        {title}
                      </NavLink>
                    ))}
                    <button onClick={() => void logout().catch(() => undefined)}>
                      <LogOut />
                      Sign out
                    </button>
                  </nav>
                </>
              )}
            </>
          ) : (
            <div className="row">
              <button className="plain" onClick={() => nav('/login')}>
                Sign in
              </button>
              <Link className="primary" to="/signup">
                Sign up
              </Link>
            </div>
          )}
        </div>
      </header>
      <Boundary key={pathname}>
        <Routes>
          <Route
            path="/status"
            element={
              <main className="page">
                <h1>System status</h1>
                <p>API and database · {status}</p>
                <Link to="/">Back to Genie</Link>
              </main>
            }
          />
          <Route path="*" element={auth ? <Private /> : <Welcome />} />
        </Routes>
      </Boundary>
      <footer className="wrap between">
        <span>Simulation only · No payments or real deliveries</span>
        <Link className="row" to="/status">
          <i className={status === 'Connected' ? 'online' : ''} />
          {status}
        </Link>
      </footer>
    </div>
  )
}
