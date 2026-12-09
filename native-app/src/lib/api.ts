// Calls to dentistinindia.in. Signed-in calls carry the session token and
// refresh it once when it has run out; if that fails the dentist is signed out.
import { Platform } from 'react-native'
import { API_URL } from './config'
import { getSession, setSession, signOut, type Session } from './auth'

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

// Turns any error reply into one short sentence a dentist can read.
// Our routes send { error: "text" }. The hosting platform (timeouts, outages)
// can send { error: { code, message } } or an HTML page instead.
function readable(body: unknown, status: number, mitigated: string | null): string {
  const e = (body as { error?: unknown } | null)?.error
  if (typeof e === 'string' && e.trim()) return e
  // The hosting firewall (Vercel) answers with a browser check page that an
  // app can't pass. Say so plainly, with a code we can recognise.
  if (mitigated) return `The website's security check blocked the app. Please tell dentistIN support. (${status} ${mitigated})`
  const code = e && typeof e === 'object' ? String((e as { code?: unknown }).code ?? '') : ''
  if (status === 429) return `Too many tries. Please wait a few minutes and try again. (${code || status})`
  if (status === 504 || /TIMEOUT/i.test(code)) return `The server took too long to answer. Please try again in a minute. (${code || status})`
  if (status >= 500) return `The server had a problem. Please try again in a minute. (${code || status})`
  if (status === 401) return 'Please sign in again.'
  if (status === 403) return `This was blocked. Please try again, or contact dentistIN support. (${code || status})`
  return `Something went wrong. Please try again. (${code || status})`
}

const TIMEOUT_MS = 30_000

async function call<T>(path: string, init: RequestInit, token?: string, timeoutMs = TIMEOUT_MS): Promise<{ status: number; body: T & { error?: string } }> {
  // Reads are safe to ask twice. A phone that just switched networks (5G to
  // Wi-Fi, SIM to SIM) can keep a dead connection that never answers; the
  // second try opens a fresh one instead of leaving grey boxes on screen.
  const method = (init.method || 'GET').toUpperCase()
  const tries = method === 'GET' ? 2 : 1
  for (let i = 1; ; i++) {
    try {
      return await callOnce<T>(path, init, token, i < tries ? Math.min(timeoutMs, 15_000) : timeoutMs)
    } catch (e) {
      if (i >= tries || !(e instanceof ApiError) || e.status !== 0) throw e
    }
  }
}

async function callOnce<T>(path: string, init: RequestInit, token: string | undefined, timeoutMs: number): Promise<{ status: number; body: T & { error?: string } }> {
  // App-Build tells the website which feed cards this build can draw (2 = recommendation
  // cards and App Home v2 posts).
  const headers: Record<string, string> = { Accept: 'application/json', 'X-DentistIn-App': 'native', 'X-DentistIn-App-Build': '2', 'X-DentistIn-App-Platform': Platform.OS }
  // FormData (photo uploads) sets its own multipart Content-Type.
  if (typeof init.body === 'string') headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  let res: Response
  let raw = ''
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, signal: ctrl.signal, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } })
    // The time limit covers reading the answer too, not only its first bytes:
    // a reply that stalls half way must end in a message, not endless loading.
    raw = await res.text()
  } catch {
    if (ctrl.signal.aborted) throw new ApiError('This is taking too long. Check your internet and try again.', 0)
    throw new ApiError('No internet connection. Please try again.', 0)
  } finally {
    clearTimeout(timer)
  }
  let body: unknown = {}
  // A plain-text answer (the article AI draft) comes back as { text }.
  try { body = raw ? JSON.parse(raw) : {} } catch { body = res.status < 400 ? { text: raw } : {} }
  if (res.status >= 400) body = { ...(body as object), error: readable(body, res.status, res.headers.get('x-vercel-mitigated')) }
  return { status: res.status, body: body as T & { error?: string } }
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

/** Bearer header for a signed-in download (File.downloadFileAsync), refreshed if close to expiry. */
export async function authHeaders(): Promise<Record<string, string>> {
  let s = getSession()
  if (!s) throw new ApiError('Please sign in again.', 401)
  if (s.expiresAt - 60 < Date.now() / 1000) s = (await refresh()) ?? s
  return { Authorization: `Bearer ${s.accessToken}`, 'X-DentistIn-App': 'native' }
}

/** Signed-in request. Throws ApiError with a message fit to show. */
export async function api<T>(path: string, init: RequestInit = {}, timeoutMs = init.body instanceof FormData ? 120_000 : TIMEOUT_MS): Promise<T> {
  let s = getSession()
  if (!s) throw new ApiError('Please sign in again.', 401)
  if (s.expiresAt - 60 < Date.now() / 1000) s = (await refresh()) ?? s
  let r = await call<T>(path, init, s.accessToken, timeoutMs)
  if (r.status === 401) {
    const fresh = await refresh()
    if (!fresh) throw new ApiError('Please sign in again.', 401)
    r = await call<T>(path, init, fresh.accessToken, timeoutMs)
  }
  if (r.status >= 400) throw new ApiError(r.body.error || 'Something went wrong. Please try again.', r.status)
  return r.body
}

/** Signed-in JSON POST/DELETE helper. */
export function send<T>(path: string, data?: unknown, method: 'POST' | 'DELETE' | 'PATCH' = 'POST', timeoutMs?: number): Promise<T> {
  return api<T>(path, { method, body: data === undefined ? undefined : JSON.stringify(data) }, timeoutMs)
}

/** GET before sign-in (which sign-in ways are on). */
export async function publicGet<T>(path: string, timeoutMs = 10_000): Promise<T> {
  const r = await call<T>(path, { method: 'GET' }, undefined, timeoutMs)
  if (r.status >= 400) throw new ApiError(r.body.error || 'Something went wrong. Please try again.', r.status)
  return r.body
}

/** Request before sign-in (login codes). */
export async function publicPost<T>(path: string, data: unknown): Promise<T> {
  const r = await call<T>(path, { method: 'POST', body: JSON.stringify(data) })
  if (r.status >= 400) throw new ApiError(r.body.error || 'Something went wrong. Please try again.', r.status)
  return r.body
}
