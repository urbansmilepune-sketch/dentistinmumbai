// POST /api/milestones — the signed-in dentist shares a special-date
// milestone that is due now ("Share On DentistIn"), or hides it for this year
// ("Not This Year"). Body: { action: 'share' | 'skip', kind, occurredOn }.
// The server works out what is due, so nobody can post a made-up date.
// One milestone shared per dentist per day.

import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { dueMilestones, istDate, loadSpecialDates } from '@/lib/milestones'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { action?: string; kind?: string; occurredOn?: string } | null
  const action = json?.action === 'skip' ? 'skip' : json?.action === 'share' ? 'share' : null
  if (!action || !json?.kind || !json.occurredOn) return NextResponse.json({ error: 'Milestone not found.' }, { status: 400 })

  const db = adminDb()
  const dates = await loadSpecialDates(viewer.id, db)
  if (!dates) return NextResponse.json({ error: 'Milestones are switched on after a quick update. Please try again later.' }, { status: 503 })
  const { data: me } = await db.from('dentists').select('created_at, clinic_name').eq('id', viewer.id).maybeSingle()
  const due = dueMilestones(me || { created_at: null }, dates).find(m => m.kind === json.kind && m.occurredOn === json.occurredOn)
  if (!due || due.kind === 'birthday') return NextResponse.json({ error: 'This milestone is not due now.' }, { status: 400 })

  if (action === 'share') {
    const dayStart = new Date(`${istDate()}T00:00:00+05:30`).toISOString()
    const { count } = await db.from('dentist_milestones').select('id', { count: 'exact', head: true })
      .eq('dentist_id', viewer.id).eq('status', 'shared').neq('kind', 'birthday').gte('created_at', dayStart)
    if ((count ?? 0) >= 1) return NextResponse.json({ error: 'You can share one milestone a day. Share this one tomorrow.' }, { status: 429 })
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
