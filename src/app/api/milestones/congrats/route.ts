// POST /api/milestones/congrats — the signed-in dentist congratulates a
// colleague. Body: { milestoneId } for a shared milestone, or
// { birthdayOf: <dentist id> } to wish a colleague who has a birthday today
// (only if that colleague chose to tell colleagues). One per person per
// milestone; the colleague gets an alert. Can't be taken back.

import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'
import { istDate, loadSpecialDates } from '@/lib/milestones'

const UUID = /^[0-9a-f-]{36}$/i

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { milestoneId?: string; birthdayOf?: string } | null
  const db = adminDb()
  let milestoneId: string | null = null
  let toId: string | null = null
  let title = ''

  if (json?.milestoneId && UUID.test(json.milestoneId)) {
    const { data: m } = await db.from('dentist_milestones').select('id, dentist_id, title, status').eq('id', json.milestoneId).maybeSingle()
    if (!m || m.status !== 'shared') return NextResponse.json({ error: 'Milestone not found.' }, { status: 404 })
    milestoneId = m.id; toId = m.dentist_id; title = m.title
  } else if (json?.birthdayOf && UUID.test(json.birthdayOf)) {
    toId = json.birthdayOf
    const today = istDate()
    const dates = await loadSpecialDates(toId, db)
    if (!dates) return NextResponse.json({ error: 'Milestones are switched on after a quick update. Please try again later.' }, { status: 503 })
    const md = dates.birthday?.slice(5)
    const isToday = md === today.slice(5) || (md === '02-29' && today.slice(5) === '02-28' && sameDayIsFeb28(today))
    if (!dates.birthday || !dates.birthdayShow || !isToday) return NextResponse.json({ error: 'No birthday today.' }, { status: 400 })
    title = 'Birthday'
    await db.from('dentist_milestones').upsert({
      dentist_id: toId, kind: 'birthday', title, years: null, occurred_on: today, audience: 'dentists', proof: 'auto', status: 'shared',
    }, { onConflict: 'dentist_id,kind,occurred_on', ignoreDuplicates: true })
    const { data: row } = await db.from('dentist_milestones').select('id').eq('dentist_id', toId).eq('kind', 'birthday').eq('occurred_on', today).maybeSingle()
    milestoneId = row?.id ?? null
  }
  if (!milestoneId || !toId) return NextResponse.json({ error: 'Milestone not found.' }, { status: 404 })
  if (toId === viewer.id) return NextResponse.json({ error: "That's your own milestone." }, { status: 400 })

  const { data: blocks } = await db.from('dentist_blocks').select('blocker_id')
    .or(`and(blocker_id.eq.${viewer.id},blocked_id.eq.${toId}),and(blocker_id.eq.${toId},blocked_id.eq.${viewer.id})`).limit(1)
  if (blocks && blocks.length) return NextResponse.json({ error: 'You can’t congratulate this dentist.' }, { status: 403 })

  const { error } = await db.from('milestone_congrats').insert({ milestone_id: milestoneId, dentist_id: viewer.id })
  if (error) {
    if (error.code === '23505') return NextResponse.json({ ok: true, already: true })
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Milestones are switched on after a quick update. Please try again later.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  }
  after(() => addAlert({ recipientId: toId!, actorId: viewer.id, kind: 'milestone_congrats', commentId: milestoneId, snippet: title }))
  return NextResponse.json({ ok: true })
}

/** 29 Feb birthdays are wished on 28 Feb in years without a 29 Feb. */
function sameDayIsFeb28(today: string): boolean {
  const y = Number(today.slice(0, 4))
  return !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)
}
