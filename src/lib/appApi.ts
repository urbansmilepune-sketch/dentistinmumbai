// Helpers for the React Native dentist app (native-app/, Dec 2026).
//
// The website signs dentists in with cookies. The native app can't share
// those, so its routes under /api/app/ hand back the Supabase session itself
// (access + refresh token) and the app sends `Authorization: Bearer <token>`
// on every call. The same Supabase users, the same login codes and the same
// dentist rows as the website: nothing new in the database.
//
// Only new routes use this file. The website's own login routes are untouched.

import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import { MAX_OTP_ATTEMPTS, failedAttemptsFor, recordFailedAttempt } from '@/lib/otpAttempts'
import { createClient as createRlsClient } from '@/lib/supabase/server'

export function serviceDb(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** A throwaway anon client: used only to mint or refresh one session. */
function anonDb(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export interface AppSession { accessToken: string; refreshToken: string; expiresAt: number }

export function toAppSession(s: Session): AppSession {
  return {
    accessToken: s.access_token,
    refreshToken: s.refresh_token,
    expiresAt: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600),
  }
}

export function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/**
 * Checks a 6-digit code from /api/auth/email-otp/send or
 * /api/auth/whatsapp-otp/send (both stored in email_otps against the
 * profile's email) with the same rules as the website: newest unused,
 * unexpired row, attempt cap, burn on success.
 */
export async function checkLoginCode(db: SupabaseClient, email: string, otp: string, opts?: { keep?: boolean }): Promise<string | null> {
  const { data: row } = await db.from('email_otps').select('*')
    .eq('email', email).is('used_at', null).gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!row) return 'That code has expired or was already used. Please ask for a new one.'
  if (failedAttemptsFor(row) >= MAX_OTP_ATTEMPTS) return 'Too many wrong codes. Please ask for a new one.'
  if (!(await bcrypt.compare(otp, row.otp_hash))) {
    const fails = await recordFailedAttempt(db, 'email_otps', row)
    if (fails >= MAX_OTP_ATTEMPTS) {
      await db.from('email_otps').update({ used_at: new Date().toISOString() }).eq('id', row.id)
      return 'Too many wrong codes. Please ask for a new one.'
    }
    return 'Incorrect code. Please check and try again.'
  }
  // keep: a right code stays usable (app sign-up checks it before creating
  // the account, then checks it again to use it up).
  if (!opts?.keep) await db.from('email_otps').update({ used_at: new Date().toISOString() }).eq('id', row.id)
  return null
}

/** A Supabase session for an existing auth user (never creates accounts). */
export async function sessionForEmail(db: SupabaseClient, email: string): Promise<AppSession | null> {
  const { data: link, error } = await db.auth.admin.generateLink({ type: 'magiclink', email })
  const tokenHash = link?.properties?.hashed_token
  if (error || !tokenHash) return null
  const { data, error: vErr } = await anonDb().auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
  if (vErr || !data.session) {
    console.error('[app/auth] verifyOtp failed', vErr?.message)
    return null
  }
  return toAppSession(data.session)
}

/** Google sign-in from the phone: the ID token Google gave the app. */
export async function sessionForGoogleIdToken(idToken: string): Promise<{ session: AppSession; email: string } | null> {
  const { data, error } = await anonDb().auth.signInWithIdToken({ provider: 'google', token: idToken })
  if (error || !data.session || !data.user?.email) {
    console.error('[app/auth/google] signInWithIdToken failed', error?.message)
    return null
  }
  return { session: toAppSession(data.session), email: data.user.email.toLowerCase() }
}

export async function refreshAppSession(refreshToken: string): Promise<AppSession | null> {
  const { data, error } = await anonDb().auth.refreshSession({ refresh_token: refreshToken })
  if (error || !data.session) return null
  return toAppSession(data.session)
}

export interface AppDentist { id: string; email: string; name: string; slug: string }

/** The dentist behind the request's Bearer token, or null. */
export async function appDentist(request: NextRequest, db: SupabaseClient): Promise<AppDentist | null> {
  const auth = request.headers.get('authorization') ?? ''
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!jwt) return null
  const { data: { user } } = await db.auth.getUser(jwt)
  const email = user?.email?.toLowerCase()
  if (!email) return null
  return dentistByEmail(db, email)
}

export async function dentistByEmail(db: SupabaseClient, email: string): Promise<AppDentist | null> {
  // Branch profiles can share one email; the first (oldest) is the main one.
  const { data } = await db.from('dentists').select('id, email, name, slug')
    .eq('email', email).order('created_at', { ascending: true }).limit(1)
  const d = data?.[0]
  return d ? { id: d.id, email, name: d.name ?? '', slug: d.slug ?? '' } : null
}

// Six roles since 15 Dec 2026 (src/lib/staffRoles.ts). roleBlocked() stays
// closed for a role a route doesn't list, so the newer roles see nothing in
// the app until its screens are given to them.
export type { StaffRole } from './staffRoles'
import type { StaffRole } from './staffRoles'

/** ilike that matches the text exactly: emails can hold "_" (a wildcard). */
const exactLike = (s: string) => s.replace(/[\\%_]/g, '\\$&')

/**
 * Clinic team members (Dec 2026, phase 5): a receptionist or associate the
 * owner invited from Team. They sign in with their own email, which has no
 * dentists row, and work on the owner's clinic. Only 'active' rows count
 * (the invite was accepted); 'pending' and 'inactive' do not.
 */
export async function staffByEmail(db: SupabaseClient, email: string): Promise<{ dentistId: string; role: StaffRole; name: string | null; status: string } | null> {
  const { data } = await db.from('clinic_staff').select('dentist_id, role, name, status')
    .ilike('email', exactLike(email)).order('invited_at', { ascending: true }).limit(5)
  const rows = (data || []) as Array<{ dentist_id: string; role: StaffRole; name: string | null; status: string }>
  const row = rows.find(r => r.status === 'active') || rows[0]
  return row ? { dentistId: row.dentist_id, role: row.role, name: row.name, status: row.status } : null
}

export interface AppMember extends AppDentist {
  /** null: the dentist themself. Otherwise the team member's role. */
  role: StaffRole | null
  /** The team member's own name (null for the dentist). */
  staffName: string | null
}

/**
 * The clinic behind the Bearer token: the dentist, or an active team member
 * working on their owner's clinic. Use it only where team members are meant
 * to reach (the Clinic tab); network and owner-only routes keep appDentist.
 */
export async function appMember(request: NextRequest, db: SupabaseClient): Promise<AppMember | null> {
  const auth = request.headers.get('authorization') ?? ''
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!jwt) return null
  const { data: { user } } = await db.auth.getUser(jwt)
  const email = user?.email?.toLowerCase()
  if (!email) return null
  const own = await dentistByEmail(db, email)
  if (own) return { ...own, role: null, staffName: null }
  const staff = await staffByEmail(db, email)
  if (!staff || staff.status !== 'active') return null
  const { data: d } = await db.from('dentists').select('id, name, slug').eq('id', staff.dentistId).maybeSingle()
  if (!d) return null
  return { id: d.id as string, email, name: (d.name as string) ?? '', slug: (d.slug as string) ?? '', role: staff.role, staffName: staff.name }
}

/** Who may sign in to the app: a dentist, or an active clinic team member. */
export async function canUseApp(db: SupabaseClient, email: string): Promise<'ok' | 'pending' | 'none'> {
  if (await dentistByEmail(db, email)) return 'ok'
  const staff = await staffByEmail(db, email)
  if (!staff) return 'none'
  return staff.status === 'active' ? 'ok' : staff.status === 'pending' ? 'pending' : 'none'
}

/**
 * Patient data for the app (Ashish's decision, 3 Dec 2026): read and written
 * exactly like the dashboard does, as the signed-in dentist through RLS, never
 * with the service role. Every query must also filter on dentist.id.
 *
 * Team members (phase 5) get their owner's clinic id here, the same way the
 * dashboard does (resolveCurrentDentist); RLS decides which tables they can
 * reach. `role` is null for the dentist; owner-only routes must refuse a
 * non-null role other than 'owner'.
 */
export async function appClinicClient(): Promise<{ supabase: Awaited<ReturnType<typeof createRlsClient>>; dentist: { id: string; email: string }; role: StaffRole | null } | null> {
  const supabase = await createRlsClient()
  const { data: { user } } = await supabase.auth.getUser()
  const email = user?.email?.toLowerCase()
  if (!email) return null
  const { data } = await supabase.from('dentists').select('id').eq('email', email).order('created_at', { ascending: true }).limit(1)
  const id = data?.[0]?.id as string | undefined
  if (id) return { supabase, dentist: { id, email }, role: null }
  // RLS lets a team member read their own clinic_staff row.
  const { data: staff } = await supabase.from('clinic_staff').select('dentist_id, role')
    .ilike('email', exactLike(email)).eq('status', 'active').limit(1)
  const row = staff?.[0] as { dentist_id: string; role: StaffRole } | undefined
  return row ? { supabase, dentist: { id: row.dentist_id, email }, role: row.role } : null
}

/** True for a team member whose role is not in `roles` (the dentist always passes). */
export function roleBlocked(role: StaffRole | null, roles: StaffRole[]): boolean {
  return role !== null && role !== 'owner' && !roles.includes(role)
}
