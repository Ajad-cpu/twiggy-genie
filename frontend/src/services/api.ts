import { useSession } from '../store/session'
import type { Auth, Update, Cart, Profile } from '../types'
export const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '').replace(/\/api$/, '')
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
async function request(
  path: string,
  data?: unknown,
  signal?: AbortSignal,
  method: Method = data === undefined ? 'GET' : 'POST',
  retry = true,
): Promise<Response> {
  const { auth, setAuth, refresh, generation } = useSession.getState()
  const response = await fetch(base + path, {
    method,
    signal,
    redirect: 'error',
    headers: {
      ...(auth ? { authorization: 'Bearer ' + auth.token } : {}),
      ...(data === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: JSON.stringify(data),
  })
  if (response.status === 401 && auth && retry) {
    if (auth === useSession.getState().auth) {
      if (!refreshing.has(auth))
        refreshing.set(
          auth,
          request('/api/auth/refresh', { refresh_token: auth.refresh_token }, undefined, 'POST', false)
            .then((r) => r.json())
            .then((a: Auth) => {
              if (useSession.getState().auth === auth) refresh(a)
            })
            .catch((e) => {
              if (useSession.getState().auth === auth && e.code === 'UNAUTHORIZED') setAuth()
            })
            .finally(() => {
              refreshing.delete(auth)
            }),
        )
      await refreshing.get(auth)
    }
    const current = useSession.getState().auth
    if (current && current !== auth && useSession.getState().generation === generation)
      return request(path, data, signal, method, false)
  }
  if (auth && generation !== useSession.getState().generation)
    throw new ApiError('SESSION_CHANGED', 'Session changed.')
  if (!response.ok) {
    const info = await response.json().catch(() => ({}))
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
