/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// Vercel cron, every day 6 PM IST (12:30 UTC). Visiting consultants
// (1 Dec 2026): the evening before an accepted visit, both the GP and the
// consultant get consultant_visit_reminder ({{1}} first name, {{2}} the other
// dentist, {{3}} when + where, {{4}} what for). Visits confirmed with a typed
// day ("Sat 11 to 3") have no date, so they get no reminder.
//
// Off until CONSULTANTS_ENABLED=true and WHATSAPP_ENABLED=true; until then a
// dry run that reports how many would be sent. ?dry=1 forces a dry run.

import { NextRequest, NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cronLog'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { addDays, consultantsEnabled, firstNameOf, istToday, loadViewerClinic, whenLine } from '@/lib/consultants'
import { sendWhatsAppTemplate, whatsAppEnabled } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const dry = request.nextUrl.searchParams.get('dry') === '1'
  const live = !dry && consultantsEnabled() && whatsAppEnabled()
  const db = adminDb()
  const tomorrow = addDays(istToday(), 1)

  const { data, error } = await db.from('consultant_requests').select('*')
    .eq('status', 'accepted').eq('visit_date', tomorrow).is('reminder_sent_at', null).limit(500)
  if (error) {
    if (isMissingColumnError(error)) return NextResponse.json({ success: true, live, skipped: 'consultant tables not created yet' })
    return NextResponse.json({ error: 'Could not read requests', detail: error.message }, { status: 500 })
  }
  const out = { due: (data || []).length, would: 0, sent: 0, failed: 0 }
  for (const r of (data || []) as Array<Record<string, any>>) {
    const [gp, cons] = await Promise.all([loadViewerClinic(r.gp_id), loadViewerClinic(r.consultant_id)])
    if (!gp || !cons) continue
    const when = whenLine(r as any, r.mode === 'send' ? { clinic_name: cons.clinic_name, area_name: cons.area_name } : gp).replace('patient to your clinic', 'patient visit')
    const what = String(r.procedures || '').slice(0, 200)
    const sends: Array<[string | null, string, string]> = [
      [cons.phone, firstNameOf(cons.name), drName(gp.name)],
      [gp.phone, firstNameOf(gp.name), drName(cons.name)],
    ]
    out.would += sends.filter(s => s[0]).length
    if (!live) continue
    for (const [phone, first, other] of sends) {
      if (!phone) continue
      const res = await sendWhatsAppTemplate(phone, 'consultant_visit_reminder', [first, other, when, what])
      if (res.success) out.sent++; else out.failed++
    }
    await db.from('consultant_requests').update({ reminder_sent_at: new Date().toISOString() }).eq('id', r.id)
  }
  return NextResponse.json({ success: true, live, date: tomorrow, ...out })
}

export const GET = withCronLog('consultant-reminders', handler)
