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
  const raw = (process.env.FCM_SERVICE_ACCOUNT || '').trim()
  if (!raw) return (account = null)
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
    const a = JSON.parse(json)
    account = a?.project_id && a?.client_email && a?.private_key ? a : null
  } catch {
    console.error('[fcm] FCM_SERVICE_ACCOUNT is not valid JSON')
    account = null
  }
  return account ?? null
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
async function sendOne(client: SupabaseClient, a: ServiceAccount, row: { id: string; token: string }, msg: AppMessage): Promise<'sent' | 'gone' | 'failed'> {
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
    console.error('[fcm] send failed', { status: res.status, code })
    return 'failed'
  } catch (e) {
    console.error('[fcm] send threw', (e as Error)?.message)
    return 'failed'
  }
}

/**
 * Alert the dentist's own phones that have the store app with alerts on.
 * msg.url must be a full https URL (city dashboard or dentistinindia.in), so
 * a tap opens the right site. Never throws. Returns true if one phone got it.
 */
export async function notifyApp(dentistId: string | null | undefined, msg: AppMessage): Promise<boolean> {
  try {
    const a = serviceAccount()
    if (!dentistId || !a) return false
    const client = db()
    const { data, error } = await client.from(APP_TOKEN_TABLE).select('id, token').eq('dentist_id', dentistId).limit(10)
    if (error || !data?.length) return false
    const results = await Promise.allSettled((data as Array<{ id: string; token: string }>).map(r => sendOne(client, a, r, msg)))
    return results.some(r => r.status === 'fulfilled' && r.value === 'sent')
  } catch (e) {
    console.error('[fcm] notifyApp threw', (e as Error)?.message)
    return false
  }
}
