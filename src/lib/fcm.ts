// Phone alerts for the DentistIn for Dentists store app (1 Dec 2026), sent
// through Firebase Cloud Messaging (HTTP v1). Works next to web push in
// src/lib/push.ts: notifyClinic / notifyNetwork call notifyApp too.
//
// Needs FCM_SERVICE_ACCOUNT in Vercel: the Firebase service-account JSON
// (paste as is, or base64 of it). Without it every send is a quiet no-op.
// Lock-screen rule as for web push: first name + initial, never treatment.

import { SignJWT, importPKCS8 } from 'jose'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const APP_TOKEN_TABLE = 'dentist_app_tokens'

type ServiceAccount = { project_id: string; client_email: string; private_key: string }
export type AppMessage = { title: string; body: string; url: string; tag?: string }

let account: ServiceAccount | null | undefined
let cached: { token: string; exp: number } | null = null

function serviceAccount(): ServiceAccount | null {
  if (account !== undefined) return account
  const raw = stripWrappingQuotes((process.env.FCM_SERVICE_ACCOUNT || '').trim())
  if (!raw) return (account = null)
  const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
  const a = parseLenient(json)
  if (!a) {
    // Never log the value itself: it holds a private key.
    console.error('[fcm] FCM_SERVICE_ACCOUNT is not valid JSON', { length: raw.length, startsWithBrace: raw.startsWith('{') })
    return (account = null)
  }
  if (typeof a.private_key === 'string') a.private_key = a.private_key.replace(/\\n/g, '\n')
  account = a?.project_id && a?.client_email && a?.private_key ? a : null
  return account ?? null
}

function stripWrappingQuotes(s: string): string {
  if (s.length >= 2 && ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'")))) {
    // Pasted with quotes around it, e.g. '{"type": ...}' or "\"{...}\"".
    const inner = s.slice(1, -1)
    if (inner.trim().startsWith('{') || /^[A-Za-z0-9+/=\s]+$/.test(inner)) return inner.trim()
  }
  return s
}

// JSON.parse, then a second try that turns real line breaks inside string
// values (a private key pasted with its newlines expanded) back into \n.
function parseLenient(json: string): any | null {
  try { return JSON.parse(json) } catch { /* try the repair below */ }
  let out = ''
  let inString = false
  let escaped = false
  for (const ch of json) {
    if (inString) {
      if (escaped) { escaped = false; out += ch; continue }
      if (ch === '\\') { escaped = true; out += ch; continue }
      if (ch === '"') { inString = false; out += ch; continue }
      if (ch === '\n') { out += '\\n'; continue }
      if (ch === '\r') continue
      out += ch
    } else {
      if (ch === '"') inString = true
      out += ch
    }
  }
  try { return JSON.parse(out) } catch { return null }
}

export function fcmConfigured(): boolean {
  return !!serviceAccount()
}

async function accessToken(a: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  if (cached && cached.exp - 60 > now) return cached.token
  const key = await importPKCS8(a.private_key, 'RS256')
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(a.client_email).setSubject(a.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(key)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.access_token) throw new Error(`token ${res.status}`)
  cached = { token: data.access_token, exp: now + Number(data.expires_in || 3600) }
  return cached.token
}

function db(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

/** Sends to one app token. 'gone' = phone uninstalled the app or turned alerts off (row removed). */
type SendResult = 'sent' | 'gone' | 'failed'
let lastError = ''

async function sendOne(client: SupabaseClient, a: ServiceAccount, row: { id: string; token: string }, msg: AppMessage): Promise<SendResult> {
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken(a)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: row.token,
          notification: { title: msg.title, body: msg.body },
          data: { url: msg.url, tag: msg.tag || '' },
          android: { priority: 'high', ttl: '86400s', notification: { tag: msg.tag || undefined } },
          apns: { payload: { aps: { sound: 'default', 'thread-id': msg.tag || undefined } } },
        },
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) return 'sent'
    const err = await res.json().catch(() => ({}))
    const code = err?.error?.details?.find?.((d: { errorCode?: string }) => d?.errorCode)?.errorCode || err?.error?.status
    if (res.status === 404 || code === 'UNREGISTERED' || (res.status === 400 && code === 'INVALID_ARGUMENT')) {
      await client.from(APP_TOKEN_TABLE).delete().eq('id', row.id)
      return 'gone'
    }
    lastError = `Firebase said ${res.status} ${code || ''}`.trim()
    console.error('[fcm] send failed', { status: res.status, code, message: err?.error?.message })
    return 'failed'
  } catch (e) {
    lastError = `Could not reach Firebase: ${(e as Error)?.message}`
    console.error('[fcm] send threw', (e as Error)?.message)
    return 'failed'
  }
}

type TokenRow = { id: string; token: string; user_email?: string | null; is_owner?: boolean | null }

/**
 * Which phones of a clinic to alert (6 Dec 2026). 'owner': the dentist's own
 * phones only (DentistIn India alerts are personal). 'staff': phones of the
 * clinic's active team members (reception, associate) who signed in to the
 * app. { email }: only the phones of one person (Send a test alert).
 */
export type AppAudience = 'owner' | 'staff' | { email: string }

const STAFF_COLS_MISSING = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /user_email|is_owner/.test(e.message || ''))

/**
 * The tokens for an audience. Before the SQL that adds user_email + is_owner
 * (dentist-app/4-run-in-supabase.sql) every row is the dentist's own phone,
 * so 'owner' still works and 'staff' finds none.
 */
async function tokensFor(client: SupabaseClient, dentistId: string, who: AppAudience): Promise<TokenRow[] | 'error'> {
  const q = (cols: string, n: number) => client.from(APP_TOKEN_TABLE).select(cols).eq('dentist_id', dentistId).limit(n)
  let { data, error } = await q('id, token, user_email, is_owner', 50)
  if (STAFF_COLS_MISSING(error)) {
    if (who === 'staff') return []
    ;({ data, error } = await q('id, token', 10))
  }
  if (error) {
    console.error('[fcm] token lookup failed', { code: error.code, message: error.message })
    return 'error'
  }
  const rows = (data || []) as unknown as TokenRow[]
  // Rows saved before the SQL have is_owner true (column default).
  const isOwner = (r: TokenRow) => r.is_owner !== false
  if (who === 'owner') return rows.filter(isOwner).slice(0, 10)
  if (typeof who === 'object') {
    const email = who.email.toLowerCase()
    return rows.filter(r => (r.user_email || '').toLowerCase() === email).slice(0, 10)
  }
  const staffRows = rows.filter(r => !isOwner(r))
  if (!staffRows.length) return []
  // Only people who are still active staff here: a removed receptionist's
  // phone stops getting this clinic's alerts at once.
  const { data: staff, error: sErr } = await client.from('clinic_staff').select('email').eq('dentist_id', dentistId).eq('status', 'active')
  if (sErr) {
    console.error('[fcm] staff lookup failed', sErr.message)
    return []
  }
  const active = new Set((staff || []).map((s: { email: string | null }) => String(s.email || '').toLowerCase()))
  return staffRows.filter(r => active.has((r.user_email || '').toLowerCase())).slice(0, 20)
}

/**
 * Alert a clinic's phones that have the store app with alerts on: by default
 * the dentist's own phones; 'staff' for the clinic team's phones.
 * msg.url must be a full https URL (city dashboard or dentistinindia.in), so
 * a tap opens the right site. Never throws. Returns true if one phone got it.
 */
export async function notifyApp(dentistId: string | null | undefined, msg: AppMessage, who: AppAudience = 'owner'): Promise<boolean> {
  try {
    const a = serviceAccount()
    if (!dentistId || !a) return false
    const client = db()
    const data = await tokensFor(client, dentistId, who)
    if (data === 'error' || !data.length) return false
    const results = await Promise.allSettled(data.map(r => sendOne(client, a, r, msg)))
    return results.some(r => r.status === 'fulfilled' && r.value === 'sent')
  } catch (e) {
    console.error('[fcm] notifyApp threw', (e as Error)?.message)
    return false
  }
}

export type AppTestResult =
  | { status: 'sent'; phones: number }
  | { status: 'not_configured' | 'no_table' | 'no_phone' | 'failed'; message: string }

/**
 * "Send a test alert" in the app: sends to every phone of this dentist and
 * says in plain words what went wrong, so a missing alert can be fixed
 * without reading server logs.
 */
export async function testApp(dentistId: string, who: AppAudience = 'owner'): Promise<AppTestResult> {
  const a = serviceAccount()
  if (!a) return { status: 'not_configured', message: 'Alerts are not set up on the server yet (FCM_SERVICE_ACCOUNT missing or not valid in Vercel).' }
  const client = db()
  const data = await tokensFor(client, dentistId, who)
  if (data === 'error') {
    return { status: 'no_table', message: 'The app alerts table is missing. Run dentist-app/2-run-in-supabase.sql in Supabase.' }
  }
  if (!data.length) return { status: 'no_phone', message: 'This phone is not saved for alerts yet. Close and reopen the app, then try again.' }
  try {
    await accessToken(a)
  } catch (e) {
    console.error('[fcm] test token exchange failed', (e as Error)?.message)
    return { status: 'failed', message: `Google refused the Firebase key (${(e as Error)?.message}). Make a new private key in Firebase and paste it into FCM_SERVICE_ACCOUNT.` }
  }
  lastError = ''
  const msg: AppMessage = { title: 'Alerts are working', body: 'You will get a ping like this for new bookings and replies.', url: 'https://dentistinindia.in/', tag: 'din-test' }
  const results = await Promise.allSettled(data.map(r => sendOne(client, a, r, msg)))
  const sent = results.filter(r => r.status === 'fulfilled' && r.value === 'sent').length
  if (sent) return { status: 'sent', phones: sent }
  const gone = results.some(r => r.status === 'fulfilled' && r.value === 'gone')
  return {
    status: 'failed',
    message: gone
      ? 'Firebase did not recognise this phone. The app and the server key may be from different Firebase projects. Close and reopen the app, then try again.'
      : lastError || 'Firebase did not accept the alert.',
  }
}
