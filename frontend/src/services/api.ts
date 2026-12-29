import { useSession } from '../store/session'
import type { Auth, Update, Cart, Profile } from '../types'

const configured = import.meta.env.VITE_API_URL
if (import.meta.env.PROD && !configured)
  throw new Error('VITE_API_URL is not set. Build the frontend with the Render backend origin.')
export const base = (configured ?? '').replace(/\/+$/, '').replace(/\/api$/, '')
if (import.meta.env.PROD) {
  if (!base) throw new Error('VITE_API_URL must be the backend origin.')
  let url: URL
  try {
    url = new URL(base)
  } catch {
    throw new Error('VITE_API_URL is not a valid URL.')
  }
  if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error('VITE_API_URL must be the public https backend origin in production.')
  if (url.pathname !== '/' || url.search || url.hash || base.endsWith('/mcp'))
    throw new Error('VITE_API_URL must be the backend origin without /api or /mcp.')
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

const refreshing = new WeakMap<Auth, Promise<void>>()
const retryableStatus = new Set([408, 429, 500, 502, 503, 504])
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function request(
  path: string,
  data?: unknown,
  signal?: AbortSignal,
  method: Method = data === undefined ? 'GET' : 'POST',
  retry = method === 'GET',
  attempt = 0,
  refreshed = false,
): Promise<Response> {
  const state = useSession.getState()
  const { auth, setAuth, refresh, generation } = state
  let response: Response
  try {
    response = await fetch(base + path, {
      method,
      signal,
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        ...(auth ? { authorization: 'Bearer ' + auth.token } : {}),
        ...(data === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: JSON.stringify(data),
    })
  } catch {
    if (retry && attempt < 2) {
      await sleep(250 * 2 ** attempt + Math.floor(Math.random() * 150))
      return request(path, data, signal, method, true, attempt + 1, refreshed)
    }
    throw new ApiError('NETWORK_ERROR', 'Unable to reach Twiggy. Check your connection and retry.')
  }

  if (response.status === 401 && auth && !refreshed) {
    if (generation === useSession.getState().generation) {
      if (!refreshing.has(auth))
        refreshing.set(
          auth,
          request('/api/auth/refresh', { refresh_token: auth.refresh_token }, undefined, 'POST', false, 0, true)
            .then((r) => r.json())
            .then((next: Auth) => {
              if (useSession.getState().auth === auth) refresh(next)
            })
            .catch((error: ApiError) => {
              if (useSession.getState().auth === auth && error.code === 'UNAUTHORIZED') setAuth()
            })
            .finally(() => {
              refreshing.delete(auth)
            }),
        )
      await refreshing.get(auth)
    }
    const current = useSession.getState().auth
    if (current && current !== auth && useSession.getState().generation === generation)
      return request(path, data, signal, method, retry, 0, true)
    if (!current) throw new ApiError('UNAUTHORIZED', 'Please sign in again.')
  }

  if (auth && generation !== useSession.getState().generation)
    throw new ApiError('SESSION_CHANGED', 'Session changed.')

  if (!response.ok) {
    const info = await response.json().catch(() => ({}))
    if (retry && attempt < 2 && retryableStatus.has(response.status)) {
      await sleep(250 * 2 ** attempt + Math.floor(Math.random() * 150))
      return request(path, data, signal, method, true, attempt + 1, refreshed)
    }
    throw new ApiError(info.code, info.message || 'Unable to reach Twiggy. Please retry.')
  }
  return response
}

export async function api<T>(
  path: string,
  data?: unknown,
  method?: Method,
  signal?: AbortSignal,
): Promise<T> {
  return (await request(path, data, signal, method)).json()
}

export async function sync() {
  const state = useSession.getState()
  const [profile, cart] = await Promise.all([api<Profile>('/api/profile'), api<Cart>('/api/cart/status')])
  if (useSession.getState().generation === state.generation && state.auth) {
    state.setProfile(profile)
    state.setCart(cart)
  }
}

export async function mutate(path: string, data?: unknown, method?: Method) {
  const state = useSession.getState()
  const updated = await api<Cart>(path, data, method)
  if (state.generation === useSession.getState().generation) state.setCart(updated)
}

export async function stream(
  path: string,
  data: unknown,
  onEvent: (event: string, payload: Update) => void,
  signal?: AbortSignal,
) {
  const generation = useSession.getState().generation
  const response = await request(path, data, signal)
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done || signal?.aborted || generation !== useSession.getState().generation) break
    buffer += value
    const parts = buffer.split('\n\n')
    buffer = parts.pop() ?? ''
    for (const part of parts) {
      if (!part.startsWith('event: ')) continue
      const [event, line] = part.split('\n')
      onEvent(event.slice(7), JSON.parse(line.slice(6)))
    }
  }
}