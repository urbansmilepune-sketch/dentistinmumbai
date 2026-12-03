// Calls to dentistinindia.in. Signed-in calls carry the session token and
// refresh it once when it has run out; if that fails the dentist is signed out.
import { API_URL } from './config'
import { getSession, setSession, signOut, type Session } from './auth'

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function call<T>(path: string, init: RequestInit, token?: string): Promise<{ status: number; body: T & { error?: string } }> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-DentistIn-App': 'native' }
  // FormData (photo uploads) sets its own multipart Content-Type.
  if (typeof init.body === 'string') headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } })
  } catch {
    throw new ApiError('No internet connection. Please try again.', 0)
  }
  const body = await res.json().catch(() => ({})) as T & { error?: string }
  return { status: res.status, body }
}

let refreshing: Promise<Session | null> | null = null
async function refresh(): Promise<Session | null> {
  const s = getSession()
  if (!s) return null
  refreshing ??= (async () => {
    try {
      const r = await call<{ session?: Session }>('/api/app/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: s.refreshToken }) })
      if (r.status === 200 && r.body.session) { await setSession(r.body.session); return r.body.session }
      if (r.status === 401) await signOut()
      return null
    } catch {
      return null
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

/** Signed-in request. Throws ApiError with a message fit to show. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let s = getSession()
  if (!s) throw new ApiError('Please sign in again.', 401)
  if (s.expiresAt - 60 < Date.now() / 1000) s = (await refresh()) ?? s
  let r = await call<T>(path, init, s.accessToken)
  if (r.status === 401) {
    const fresh = await refresh()
    if (!fresh) throw new ApiError('Please sign in again.', 401)
    r = await call<T>(path, init, fresh.accessToken)
  }
  if (r.status >= 400) throw new ApiError(r.body.error || 'Something went wrong. Please try again.', r.status)
  return r.body
}

/** Signed-in JSON POST/DELETE helper. */
export function send<T>(path: string, data?: unknown, method: 'POST' | 'DELETE' | 'PATCH' = 'POST'): Promise<T> {
  return api<T>(path, { method, body: data === undefined ? undefined : JSON.stringify(data) })
}

/** Request before sign-in (login codes). */
export async function publicPost<T>(path: string, data: unknown): Promise<T> {
  const r = await call<T>(path, { method: 'POST', body: JSON.stringify(data) })
  if (r.status >= 400) throw new ApiError(r.body.error || 'Something went wrong. Please try again.', r.status)
  return r.body
}
