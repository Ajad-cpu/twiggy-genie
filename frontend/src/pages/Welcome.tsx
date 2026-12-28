import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LoaderCircle, Sparkles } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { api, ApiError } from '../services/api'
import { useSession } from '../store/session'
import { cities, type Auth } from '../types'
import { Allergies, DietOptions, Notice, useLoad } from '../components/Common'
export function Welcome() {
  const nav = useNavigate(),
    location = useLocation(),
    path = location.pathname
  const signup = path === '/signup',
    login = path === '/login',
    home = !signup && !login
  const [show, toggle] = useState(false),
    [busy, set] = useState(''),
    [error, fail] = useState('')
  const { error: configError } = useLoad<{ nimConfigured: boolean }>('/api/config')
  const created = !!(location.state as { created?: boolean } | null)?.created
  async function enter(action: string, body: object) {
    set(action)
    fail('')
    try {
      if (action === 'signup') {
        await api('/api/auth/signup', body)
        set('')
        nav('/login', { replace: true, state: { created: true } })
        return
      }
      const auth = await api<Auth>('/api/auth/login', body)
      useSession.getState().setAuth(auth)
      nav(sessionStorage.getItem('twiggy.invite') ? '/groups' : '/discover', { replace: true })
    } catch (e) {
      fail(
        e instanceof ApiError && e.code === 'CONFLICT'
          ? 'That email is already registered. Sign in instead.'
          : (e as Error).message,
      )
    } finally {
      if (action !== 'signup') set('')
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
            <Link className="primary" to="/signup">
              Create account <ArrowRight />
            </Link>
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
                signup
                  ? {
                      ...fields,
                      budget: fields.budget ? Number(fields.budget) : null,
                      allergens: form.getAll('allergens'),
                    }
                  : fields,
              )
            }}
          >
            {created && signup ? (
              <div className="notice success">
                <p>Account created successfully. Please sign in to continue.</p>
                <Link className="primary" to="/login">
                  Sign in <ArrowRight />
                </Link>
              </div>
            ) : (
              <>
                {created && login && (
                  <div className="notice success">
                    <p>Account created successfully. Please sign in to continue.</p>
                  </div>
                )}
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
                    <label>
                      Confirm password
                      <input type="password" name="confirmPassword" required minLength={10} maxLength={128} placeholder="Enter the same password again" />
                    </label>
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
                    <label>
                      Default budget (optional)
                      <input type="number" name="budget" min="0.01" max="1000000" step="0.01" placeholder="500" inputMode="decimal" />
                    </label>
                  </>
                )}
                <button className="primary" disabled={!!busy}>
                  {busy ? <LoaderCircle className="animate-spin" /> : signup ? 'Create account' : 'Sign in'}
                </button>
                <Link to={signup ? '/login' : '/signup'}>
                  {signup ? 'Already registered? Sign in' : 'New to Twiggy? Create account'}
                </Link>
              </>
            )}
            <Notice error={error || configError} />
          </form>
        )}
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
      </section>
    </main>
  )
}
