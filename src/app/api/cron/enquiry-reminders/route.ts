// Vercel cron, daily 8:15 AM IST (02:45 UTC). Enquiry tracker part 3
// (15 Dec 2026).
//
// 1. Call-back reminder. For every clinic with open enquiries whose call-back
//    is due today or overdue, one phone alert to the owner dentist (whole
//    clinic) and one to each team member who has enquiries given to them
//    (their own only). Text carries counts only, never a patient's name.
// 2. Clean-up (spec Q11). Enquiries marked lost more than 2 years ago are
//    erased the same way as an erase on request: name, phone, email and
//    notes wiped, counts kept, a one-way fingerprint logged.
import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { withCronLog } from '@/lib/cronLog'
import { cronTimeBudget } from '@/lib/cronBudget'
import { notifyPerson } from '@/lib/push'
import { istDay } from '@/lib/leads'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const LEADS_URL = '/for-dentists/dashboard/leads'
const PAGE = 1000

type Row = { dentist_id: string; assigned_to: string | null; next_follow_up_at: string }
type Tally = { today: number; overdue: number }

function text(t: Tally): string {
  const parts: string[] = []
  if (t.overdue) parts.push(`${t.overdue} overdue`)
  if (t.today) parts.push(`${t.today} due today`)
  return `Enquiry call-backs: ${parts.join(', ')}. Tap to see who to call.`
}

async function dueLeads(db: SupabaseClient, endOfToday: string): Promise<Row[] | string> {
  const out: Row[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('clinic_leads')
      .select('dentist_id, assigned_to, next_follow_up_at')
      .is('erased_at', null)
      .not('status', 'in', '(converted,lost)')
      .not('next_follow_up_at', 'is', null)
      .lte('next_follow_up_at', endOfToday)
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) return error.message
    out.push(...((data ?? []) as Row[]))
    if (!data || data.length < PAGE) return out
  }
}

async function eraseOldLost(db: SupabaseClient, outOfTime: () => boolean): Promise<number> {
  const cutoff = new Date(Date.now() - 730 * 86400000).toISOString()
  const { data, error } = await db.from('clinic_leads')
    .select('id, dentist_id, phone')
    .eq('status', 'lost').is('erased_at', null).lt('lost_at', cutoff)
    .limit(300)
  if (error) { console.error('[cron/enquiry-reminders] old lost lookup failed', error.message); return 0 }
  let n = 0
  for (const l of data ?? []) {
    if (outOfTime()) break
    const phone = String(l.phone || '')
    const { error: logErr } = await db.from('clinic_lead_erasures').insert({
      dentist_id: l.dentist_id, lead_id: l.id,
      phone_hash: /^\d{10}$/.test(phone) ? createHash('sha256').update(phone, 'utf8').digest('hex') : null,
      reason: 'Lost more than 2 years ago (automatic)', erased_by_user: null, erased_by_name: 'Automatic',
    })
    if (logErr) { console.error('[cron/enquiry-reminders] erasure log failed', logErr.message); continue }
    const { error: upErr } = await db.from('clinic_leads').update({
      erased_at: new Date().toISOString(), name: null, phone: '', phone_raw: null, email: null,
      source_detail: null, interest_text: null, patient_id: null, appointment_id: null,
      assigned_to: null, next_follow_up_at: null,
    }).eq('id', l.id)
    if (upErr) { console.error('[cron/enquiry-reminders] erase failed', upErr.message); continue }
    await db.from('clinic_lead_events').update({ note: null }).eq('lead_id', l.id)
    await db.from('clinic_lead_events').insert({
      dentist_id: l.dentist_id, lead_id: l.id, kind: 'erased', actor_name: 'Automatic', source: 'auto', actor_user: null,
    })
    n++
  }
  return n
}

async function handler(request: NextRequest) {
  const auth = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Supabase env not configured' }, { status: 500 })
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const { outOfTime } = cronTimeBudget(maxDuration)

  const day = istDay(new Date())
  const startOfToday = new Date(`${day}T00:00:00+05:30`).toISOString()
  const endOfToday = new Date(`${day}T23:59:59.999+05:30`).toISOString()

  const rows = await dueLeads(db, endOfToday)
  if (typeof rows === 'string') return NextResponse.json({ error: rows }, { status: 500 })

  // clinic → totals; clinic + staff id → their own totals
  const clinics = new Map<string, Tally>()
  const people = new Map<string, Tally & { dentistId: string; staffId: string }>()
  for (const r of rows) {
    const overdue = r.next_follow_up_at < startOfToday
    const c = clinics.get(r.dentist_id) ?? { today: 0, overdue: 0 }
    if (overdue) c.overdue++; else c.today++
    clinics.set(r.dentist_id, c)
    if (r.assigned_to) {
      const key = `${r.dentist_id}:${r.assigned_to}`
      const p = people.get(key) ?? { today: 0, overdue: 0, dentistId: r.dentist_id, staffId: r.assigned_to }
      if (overdue) p.overdue++; else p.today++
      people.set(key, p)
    }
  }

  // Emails of the team members with enquiries given to them (active only).
  const staffIds = [...new Set([...people.values()].map(p => p.staffId))]
  const emails = new Map<string, string>()
  for (let i = 0; i < staffIds.length; i += 200) {
    const { data } = await db.from('clinic_staff').select('id, email, status').in('id', staffIds.slice(i, i + 200))
    for (const s of data ?? []) if (s.status === 'active' && s.email) emails.set(s.id as string, String(s.email))
  }

  let owners = 0, staff = 0, stopped = 0
  for (const [dentistId, t] of clinics) {
    if (outOfTime()) { stopped++; continue }
    await notifyPerson(dentistId, 'owner', { title: 'Enquiries to call', body: text(t), url: LEADS_URL, tag: `enquiries-${day}` })
    owners++
  }
  for (const p of people.values()) {
    const email = emails.get(p.staffId)
    if (!email) continue
    if (outOfTime()) { stopped++; continue }
    await notifyPerson(p.dentistId, { email }, { title: 'Your enquiries to call', body: text(p), url: `${LEADS_URL}?mine=1`, tag: `enquiries-${day}` })
    staff++
  }

  const erased = outOfTime() ? 0 : await eraseOldLost(db, outOfTime)
  return NextResponse.json({ ok: true, clinics: owners, staff, left_for_next_run: stopped, old_lost_erased: erased })
}

export const GET = withCronLog('enquiry-reminders', handler)
