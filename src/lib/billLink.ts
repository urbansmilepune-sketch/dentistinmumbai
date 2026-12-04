// Shareable bill links for the app (Phase 2 front desk, Dec 2026).
//
// The app's "Share PDF" sends the patient a link like
// https://<city domain>/api/bill/<token>, which opens the same invoice PDF the
// dashboard downloads. The token names one invoice and an expiry, signed with
// a key derived from the Supabase service key (like waLoginLink.ts), so it
// can't be guessed, forged or edited to open another bill.
import { createHmac, createHash, timingSafeEqual } from 'crypto'

const TTL_SECONDS = 60 * 24 * 3600 // 60 days: long enough for a patient to find it again

function key(): Buffer | null {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!base) return null
  return createHash('sha256').update(`bill-pdf-link:v1:${base}`).digest()
}

function sign(body: string, k: Buffer): string {
  return createHmac('sha256', k).update(body).digest('base64url').slice(0, 32)
}

export function billToken(invoiceId: string, now = Date.now()): string | null {
  const k = key()
  if (!k) return null
  const body = `${invoiceId}.${Math.floor(now / 1000) + TTL_SECONDS}`
  return `${Buffer.from(body).toString('base64url')}.${sign(body, k)}`
}

export function checkBillToken(token: string, now = Date.now()): { ok: true; invoiceId: string } | { ok: false; reason: 'invalid' | 'expired' } {
  const k = key()
  const [b64, sig] = String(token || '').split('.')
  if (!k || !b64 || !sig) return { ok: false, reason: 'invalid' }
  let body = ''
  try { body = Buffer.from(b64, 'base64url').toString('utf8') } catch { return { ok: false, reason: 'invalid' } }
  const want = Buffer.from(sign(body, k))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: 'invalid' }
  const [invoiceId, exp] = body.split('.')
  if (!invoiceId || !/^\d+$/.test(exp || '')) return { ok: false, reason: 'invalid' }
  if (Number(exp) * 1000 < now) return { ok: false, reason: 'expired' }
  return { ok: true, invoiceId }
}
