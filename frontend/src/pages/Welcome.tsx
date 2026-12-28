import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LoaderCircle, Sparkles, UserRound, LockKeyhole, Mail } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { api, ApiError } from '../services/api'
import { useSession } from '../store/session'
import { cities, type Auth } from '../types'
import { CopyButton, Allergies, DietOptions, Notice, useLoad } from '../components/Common'
const email = 'demo@twiggy.example',
  password = 'TwiggyDemo@2026'
export function Welcome() {
  const nav = useNavigate(),
    path = useLocation().pathname
  const signup = path === '/signup',
    login = path === '/login',
    home = !signup && !login
  const [show, toggle] = useState(false),
    [busy, set] = useState(''),
    [error, fail] = useState('')
  const { data, error: configError } = useLoad<{ demo: boolean }>('/api/config')
  async function enter(action: string, body: object) {
    set(action)
    fail('')
    try {
      const auth = await api<Auth>('/api/auth/' + action, body)
      useSession.getState().setAuth(auth)
      nav(sessionStorage.getItem('twiggy.invite') ? '/groups' : signup ? '/chat' : '/discover', {
        replace: true,
      })
    } catch (e) {
      fail(
        e instanceof ApiError && e.code === 'CONFLICT'
          ? 'That email is already registered. Sign in instead.'
          : (e as Error).message,
      )
    } finally {
      set('')
    }
  }
  return (
    <main className="welcome">
      <section className="intro">
        {home ? (
          <>
            <div className="eyebrow row">
              <Sparkles /> Your food ordering assistant
            </div>
            <h1>
              You crave it.
              <br />
              <em>Genie finds it.</em>
            </h1>
            <p className="lead">
              Discover local favourites or tell Genie what you’re craving. Set a budget, share your dietary
              needs and review every order.
            </p>
            {data?.demo ? (
              <div className="demo stack">
                <div className="between">
                  <strong className="row">
                    <UserRound /> Twiggy Demo
                  </strong>
                  <span className="tag">Private session</span>
                </div>
                <div className="keys">
                  {[
                    [Mail, 'email', email],
                    [LockKeyhole, 'password', password],
                  ].map(([Icon, label, value]) => (
                    <div className="row" key={String(label)}>
                      <Icon />
                      <div className="mr-auto">
                        <small>{String(label)}</small>
                        <div>{String(value)}</div>
                      </div>
                      <CopyButton label={String(label)} value={String(value)} />
                    </div>
                  ))}
                </div>
                <button className="primary orange" disabled={!!busy} onClick={() => enter('demo', {})}>
                  {busy ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <>
                      Try Live Demo <ArrowRight />
                    </>
                  )}
                </button>
              </div>
            ) : (
              <Link className="primary" to="/signup">
                Create account <ArrowRight />
              </Link>
            )}
          </>
        ) : (
          <form
            key={path}
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const fields = Object.fromEntries(form)
              void enter(
                signup ? 'signup' : 'login',
                signup ? { ...fields, allergens: form.getAll('allergens') } : fields,
              )
            }}
          >
            <h1>{signup ? 'Join Twiggy' : 'Welcome back'}</h1>
            {signup && (
              <label>
                Display name
                <input name="displayName" required maxLength={64} autoComplete="name" />
              </label>
            )}
            <label>
              Email
              <input type="email" name="email" autoComplete="email" required placeholder="you@example.com" />
            </label>
            <div className="relative">
              <label>
                Password
                <input
                  type={show ? 'text' : 'password'}
                  className="pr-14!"
                  required
                  minLength={10}
                  maxLength={128}
                  name="password"
                  placeholder="At least 10 characters"
                  autoComplete={signup ? 'new-password' : 'current-password'}
                />
              </label>
              <button
                type="button"
                aria-label={show ? 'Hide password' : 'Show password'}
                className="icon absolute bottom-1 right-2"
                onClick={() => toggle(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {signup && (
              <>
                <div className="pair">
                  <label>
                    Delivery city
                    <select name="city">
                      {cities.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Diet
                    <select name="diet">
                      <DietOptions />
                    </select>
                  </label>
                </div>
                <fieldset>
                  <legend>Allergies</legend>
                  <Allergies />
                </fieldset>
              </>
            )}
            <button className="primary" disabled={!!busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : signup ? 'Create account' : 'Sign in'}
            </button>
            <Link to={signup ? '/login' : '/signup'}>
              {signup ? 'Already registered? Sign in' : 'New to Twiggy? Create account'}
            </Link>
            {login && data?.demo && (
              <button type="button" className="secondary" disabled={!!busy} onClick={() => enter('demo', {})}>
                Try Live Demo
              </button>
            )}
          </form>
        )}
        <Notice error={error || configError} />
      </section>
      <div className="feast">
        <img src="/feast.jpg" alt="Illustrative biryani, paneer curry and naan" />
        {home && (
          <div className="example">
            <div className="row">
              <Sparkles /> Ask Genie
            </div>
            “Something spicy under ₹300, no peanuts.”
          </div>
        )}
      </div>
    </main>
  )
}
