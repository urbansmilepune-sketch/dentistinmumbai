// Vercel cron — daily 9 AM IST (3:30 UTC). Wishes happy birthday to every
// patient whose date_of_birth's month + day match today (IST). Dedupe via
// message_log: a row with message_type='birthday' for this patient since
// Jan 1 of the current year means they've already been greeted.
//
// Required env:
//   CRON_SECRET                          — Vercel cron auth (Bearer header)
//   NEXT_PUBLIC_SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY            — cron bypasses RLS
//   MSG91_AUTH_KEY, MSG91_SENDER_ID      — see src/lib/sms.ts
//
// Channel (23 Dec 2026): WhatsApp. Airtel DLT rejected the birthday SMS as
// promotional, so the wish goes out as the MARKETING WhatsApp template
// patient_birthday_wish ({{1}} first name, {{2}} clinic) when
//   WHATSAPP_ENABLED=true and BIRTHDAY_WHATSAPP_ENABLED=true
// (turn the second on only after Meta approves the template). Patients who
// replied STOP to our WhatsApp number (whatsapp_opt_outs) are skipped.
//
// SMS is only a fallback, and only if MSG91_TEMPLATE_ID_BIRTHDAY is ever set
// (a promotional DLT template; not set today). Positional vars: var1 =
// patient first name, var2 = clinic name.

import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { withCronLog } from '@/lib/cronLog'
import { adminClient, logSentMessage, patientHasMessageSince, sendSMSAndLog } from '@/lib/messageLog'
import { sendBirthdayWishWhatsApp, whatsAppEnabled } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const IST_TZ = 'Asia/Kolkata'

function istTodayMD(): string {
  // en-CA → YYYY-MM-DD; we want MM-DD to match Postgres to_char(...,'MM-DD').
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  return ymd.slice(5)
}

function startOfThisYearIST(): Date {
  // Birthday should fire once per calendar year. The dedupe window is
  // Jan 1 IST onward — convert IST-Jan-1 to UTC for the message_log query.
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  const yearStr = ymd.slice(0, 4)
  // IST is UTC+5:30, so IST midnight 1 Jan is UTC 18:30 Dec 31. Going
  // through Date.UTC keeps the comparison correct without pulling in a tz
  // library.
  return new Date(Date.UTC(Number(yearStr), 0, 1, -5, -30))
}

interface PatientRow {
  id: string
  name: string | null
  phone: string | null
  date_of_birth: string | null
  opt_out_communications: boolean | null
  dentist_id: string
  dentists: { clinic_name: string | null; name: string | null } | null
}

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const useWhatsApp = whatsAppEnabled() && process.env.BIRTHDAY_WHATSAPP_ENABLED === 'true'
  const templateId = process.env.MSG91_TEMPLATE_ID_BIRTHDAY || ''
  if (!useWhatsApp && !templateId) {
    return NextResponse.json({ ok: true, eligible: 0, sent: 0, skipped: 'birthday wishes off: set BIRTHDAY_WHATSAPP_ENABLED=true (and WHATSAPP_ENABLED=true)' })
  }

  const todayMD = istTodayMD()
  const yearStart = startOfThisYearIST()
  let db
  try { db = adminClient() } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'env not configured' }, { status: 500 })
  }

  // Filter via the partial index created by 20260521180000. to_char on a
  // date column is immutable so Postgres can use the expression index for
  // the equality match.
  const { data, error } = await db
    .from('patients')
    .select(`
      id, name, phone, date_of_birth, opt_out_communications, dentist_id,
      dentists(clinic_name, name)
    `)
    .not('date_of_birth', 'is', null)
    .filter('date_of_birth', 'gte', '1900-01-01') // sanity floor
    // Postgres-side MM-DD match on the index — passed via .filter so the
    // Supabase client doesn't try to wrap to_char() with quotes.
    .filter('date_of_birth::text', 'like', `____-${todayMD}`)

  if (error) {
    console.error('[cron/birthday-wishes] query failed', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const rows = (data ?? []) as unknown as PatientRow[]
  const stopped = useWhatsApp ? await whatsAppStopList(db) : new Set<string>()
  const startedAt = Date.now()
  let sent = 0, failed = 0, skipped = 0, viaWhatsApp = 0, viaSms = 0, leftForRetry = 0
  for (const p of rows) {
    // Stop cleanly before the 60 s limit; a manual re-run the same day
    // picks up the rest, and the yearly dedupe prevents doubles.
    if (Date.now() - startedAt > 50_000) { leftForRetry = rows.length - (sent + failed + skipped); break }
    if (!p.phone || p.opt_out_communications) { skipped++; continue }
    if (stopped.has(p.phone.replace(/\D/g, '').slice(-10))) { skipped++; continue }
    // Year-scoped dedupe — a cron retry inside the same year won't
    // re-greet, but next year's run starts fresh.
    const already = await patientHasMessageSince(db, p.id, 'birthday', yearStart)
    if (already) { skipped++; continue }

    const firstName = (p.name || 'there').split(/\s+/)[0]
    const clinic = p.dentists?.clinic_name || p.dentists?.name || 'our clinic'

    if (useWhatsApp) {
      const w = await sendBirthdayWishWhatsApp({ patientPhone: p.phone, firstName, clinicName: clinic })
      if (w.success || !templateId) {
        await logSentMessage({
          db,
          dentist_id: p.dentist_id,
          patient_id: p.id,
          message_type: 'birthday',
          channel: 'whatsapp',
          message_content: `Happy birthday — ${clinic}`,
          status: w.success ? 'sent' : 'failed',
        })
        if (w.success) { sent++; viaWhatsApp++ } else failed++
        continue
      }
      // WhatsApp failed (e.g. number not on WhatsApp) and an SMS template exists.
    }

    const r = await sendSMSAndLog({
      db,
      dentist_id: p.dentist_id,
      patient_id: p.id,
      phone: p.phone,
      templateId,
      variables: [firstName, clinic],
      message_type: 'birthday',
      contentSummary: `Happy birthday — ${clinic}`,
    })
    if (r.ok) { sent++; viaSms++ } else failed++
  }

  return NextResponse.json({ ok: true, todayMD, channel: useWhatsApp ? 'whatsapp' : 'sms', eligible: rows.length, sent, viaWhatsApp, viaSms, failed, skipped, leftForRetry })
}

/** Last 10 digits of every number that replied STOP to our WhatsApp. */
async function whatsAppStopList(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from('whatsapp_opt_outs').select('phone10').limit(10000)
  if (error) {
    console.error('[cron/birthday-wishes] whatsapp_opt_outs read failed', error.message)
    return new Set()
  }
  return new Set(((data || []) as Array<{ phone10: string | null }>).map(r => String(r.phone10 || '')).filter(Boolean))
}

export const GET = withCronLog('birthday-wishes', handler)
