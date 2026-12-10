// Admin "Open Their Clinic Panel" (9 Dec 2026), server side.
//
// Flow: the owner admin (admin_users.role = 'superadmin') presses Open Their
// Clinic Panel on /admin/dentists/<id>. /api/admin/clinic-view/start logs an
// admin_clinic_access row and returns a one-time link (2 minutes) to
// /api/admin-view/enter on another domain, so the admin's own sign-in on the
// admin domain is untouched. enter signs that window in as the dentist
// (generateLink -> verifyOtp, same as clinic-handoff) and sets the signed
// dn_admin_view cookie. While that cookie is valid:
//   - an orange bar shows on every panel page (AdminViewBar),
//   - View Only stops saving (browser Supabase client + fetch guard),
//   - no WhatsApp / SMS / email / app alert goes out (adminViewMessagesOff),
//   - the dentist's activity numbers are not touched (pings skipped).
// Exit (or 30 minutes) signs this window out and closes the access row.

import { createHmac, timingSafeEqual } from 'crypto'
import { ADMIN_VIEW_COOKIE, peekAdminView, type AdminViewPayload } from './adminViewToken'

function secret(): string {
  return `admin-view:${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`
}

function b64url(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function sig(body: string): string {
  return createHmac('sha256', secret()).update(body).digest('base64url')
}

export function signPayload(obj: object): string {
  const body = b64url(JSON.stringify(obj))
  return `${body}.${sig(body)}`
}

export function verifySigned(raw: string | null | undefined): string | null {
  if (!raw) return null
  const v = decodeURIComponent(raw)
  const i = v.lastIndexOf('.')
  if (i < 1) return null
  const body = v.slice(0, i)
  const given = Buffer.from(v.slice(i + 1))
  const want = Buffer.from(sig(body))
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null
  return body
}

/** A valid, unexpired admin-view payload from a raw cookie value. */
export function verifyAdminView(raw: string | null | undefined): AdminViewPayload | null {
  if (!verifySigned(raw)) return null
  const p = peekAdminView(raw)
  if (!p || p.exp < Date.now()) return null
  return p
}

/** Same as verifyAdminView but keeps an expired one (to close it on exit). */
export function verifyAdminViewAllowExpired(raw: string | null | undefined): AdminViewPayload | null {
  if (!verifySigned(raw)) return null
  return peekAdminView(raw)
}

/** The current request's admin view, or null. Safe outside a request. */
export async function currentAdminView(): Promise<AdminViewPayload | null> {
  try {
    const { cookies } = await import('next/headers')
    const store = await cookies()
    return verifyAdminView(store.get(ADMIN_VIEW_COOKIE)?.value)
  } catch {
    return null
  }
}

/** 'active' | 'expired' | null for this request's admin-view cookie. */
export async function adminViewState(): Promise<'active' | 'expired' | null> {
  try {
    const { cookies } = await import('next/headers')
    const raw = (await cookies()).get(ADMIN_VIEW_COOKIE)?.value
    const p = verifyAdminViewAllowExpired(raw)
    if (!p) return null
    return p.exp < Date.now() ? 'expired' : 'active'
  } catch {
    return null
  }
}

/** True when this request comes from an admin inside a clinic panel: then
 *  nothing may be sent to patients or to the dentist. Cron jobs and normal
 *  dentists have no such cookie, so they are unaffected. */
export async function adminViewMessagesOff(): Promise<boolean> {
  try {
    const { cookies } = await import('next/headers')
    const store = await cookies()
    // Any admin-view cookie with a good signature, even an expired one.
    return !!verifyAdminViewAllowExpired(store.get(ADMIN_VIEW_COOKIE)?.value)
  } catch {
    return false
  }
}

export function adminViewCookieOptions(expMs: number) {
  return {
    path: '/',
    httpOnly: false, // the panel's browser code reads it to show the bar and block saving
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: Math.max(0, Math.floor((expMs - Date.now()) / 1000)),
  }
}

/** One-time entry ticket (2 minutes) carried in the enter link. */
export type EnterTicket = { a: string; host: string; exp: number }
export function signTicket(t: EnterTicket): string { return signPayload(t) }
export function readTicket(raw: string | null | undefined): EnterTicket | null {
  const body = verifySigned(raw)
  if (!body) return null
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as EnterTicket
    if (!t?.a || typeof t.exp !== 'number' || t.exp < Date.now()) return null
    return t
  } catch {
    return null
  }
}
