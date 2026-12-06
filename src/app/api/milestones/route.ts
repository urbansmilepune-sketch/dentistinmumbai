// POST /api/milestones — the signed-in dentist shares a special-date
// milestone that is due now ("Share On DentistIn"), or hides it for this year
// ("Not This Year"). Body: { action: 'share' | 'skip', kind, occurredOn }.
// Also { action: 'first', type, detail, note, occurredOn } to post a career
// first, and { action: 'remove', id } to take down one of their own.
// The server works out what is due, so nobody can post a made-up date.
// One milestone shared per dentist per day.

import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { dueMilestones, istDate, isValidDate, loadSpecialDates } from '@/lib/milestones'
import { careerFirstTitle, FIRST_NOTE_MAX } from '@/lib/careerFirsts'

const UUID = /^[0-9a-f-]{36}$/i
const NOT_READY = 'Milestones are switched on after a quick update. Please try again later.'

/** True when this dentist already shared a milestone today (India time). */
async function sharedToday(db: ReturnType<typeof adminDb>, dentistId: string): Promise<boolean> {
  const dayStart = new Date(`${istDate()}T00:00:00+05:30`).toISOString()
  const { count } = await db.from('dentist_milestones').select('id', { count: 'exact', head: true })
    .eq('dentist_id', dentistId).eq('status', 'shared').neq('kind', 'birthday').gte('created_at', dayStart)
  return (count ?? 0) >= 1
}

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { action?: string; kind?: string; occurredOn?: string; id?: string; type?: string; detail?: string; note?: string } | null

  // Part 2 (6 Dec 2026): remove one of my own milestones (posted by mistake).
  if (json?.action === 'remove') {
    if (!json.id || !UUID.test(json.id)) return NextResponse.json({ error: 'Milestone not found.' }, { status: 400 })
    const { error } = await adminDb().from('dentist_milestones').delete().eq('id', json.id).eq('dentist_id', viewer.id).neq('kind', 'birthday')
    if (error) return NextResponse.json({ error: isMissingColumnError(error) ? NOT_READY : 'Could not remove. Please try again.' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // Part 2 (6 Dec 2026): a career first the dentist announces. Self-declared.
  if (json?.action === 'first') {
    const title = careerFirstTitle(String(json.type || ''), String(json.detail || ''))
    if (!title) return NextResponse.json({ error: 'Please pick what happened and fill in the details.' }, { status: 400 })
    const today = istDate()
    const on = json.occurredOn || today
    if (!isValidDate(on) || on < '1950-01-01' || on > today) return NextResponse.json({ error: 'Please check the date.' }, { status: 400 })
    const note = String(json.note || '').replace(/\s+$/g, '').slice(0, FIRST_NOTE_MAX) || null
    const db = adminDb()
    if (await sharedToday(db, viewer.id)) return NextResponse.json({ error: 'You can share one milestone a day. Post this one tomorrow.' }, { status: 429 })
    const { data, error } = await db.from('dentist_milestones').insert({
      dentist_id: viewer.id, kind: 'career_first', title, years: null, occurred_on: on,
      audience: 'everyone', proof: 'self', note, status: 'shared',
    }).select('id').maybeSingle()
    if (error) {
      if (error.code === '23505') return NextResponse.json({ error: 'You already posted a career first for that date. Pick another date or remove the old one.' }, { status: 409 })
      if (isMissingColumnError(error)) return NextResponse.json({ error: NOT_READY }, { status: 503 })
      console.error('[milestones] first', error)
      return NextResponse.json({ error: 'Could not post. Please try again.' }, { status: 500 })
    }
    return NextResponse.json({ ok: true, id: data?.id ?? null })
  }

  const action = json?.action === 'skip' ? 'skip' : json?.action === 'share' ? 'share' : null
  if (!action || !json?.kind || !json.occurredOn) return NextResponse.json({ error: 'Milestone not found.' }, { status: 400 })

  const db = adminDb()
  const dates = await loadSpecialDates(viewer.id, db)
  if (!dates) return NextResponse.json({ error: 'Milestones are switched on after a quick update. Please try again later.' }, { status: 503 })
  const { data: me } = await db.from('dentists').select('created_at, clinic_name').eq('id', viewer.id).maybeSingle()
  const due = dueMilestones(me || { created_at: null }, dates).find(m => m.kind === json.kind && m.occurredOn === json.occurredOn)
  if (!due || due.kind === 'birthday') return NextResponse.json({ error: 'This milestone is not due now.' }, { status: 400 })

  if (action === 'share' && await sharedToday(db, viewer.id)) {
    return NextResponse.json({ error: 'You can share one milestone a day. Share this one tomorrow.' }, { status: 429 })
  }

  const { data, error } = await db.from('dentist_milestones').upsert({
    dentist_id: viewer.id, kind: due.kind, title: due.title, years: due.years, occurred_on: due.occurredOn,
    audience: due.audience, proof: 'auto', status: action === 'share' ? 'shared' : 'skipped',
    created_at: new Date().toISOString(),
  }, { onConflict: 'dentist_id,kind,occurred_on' }).select('id').maybeSingle()
  if (error) {
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Milestones are switched on after a quick update. Please try again later.' }, { status: 503 })
    console.error('[milestones] save', error)
    return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, id: data?.id ?? null })
}
