// GET /api/app/milestones  (React Native app, 7 Dec 2026): My Milestones,
// as on dentistinindia.in/milestones: due today, my special dates, what I
// shared (with congrats), and the choices for career firsts and numbers.
// Writes use /api/milestones, /api/milestones/dates and /congrats.
import { NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { EMPTY_DATES, istDate, loadMyMilestones, loadSpecialDates, loadCelebrations } from '@/lib/milestones'
import { CAREER_FIRSTS } from '@/lib/careerFirsts'
import { PROUD_PERIODS, PROUD_TREATMENTS } from '@/lib/proudNumbers'
import { NATIONAL_ORIGIN } from '@/config/cities'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const { data: me } = await db.from('dentists').select('created_at, clinic_name').eq('id', viewer.id).maybeSingle()
  const [dates, mine, celebrating] = await Promise.all([
    loadSpecialDates(viewer.id, db),
    loadMyMilestones({ id: viewer.id, created_at: me?.created_at ?? null, clinic_name: me?.clinic_name ?? null }),
    loadCelebrations({ id: viewer.id, city: viewer.city }, 10).catch(() => []),
  ])
  const { data: rows } = dates
    ? await db.from('dentist_milestones').select('id, kind, title, occurred_on, audience, proof').eq('dentist_id', viewer.id).eq('status', 'shared')
      .order('occurred_on', { ascending: false }).limit(30)
    : { data: [] as Array<{ id: string; kind: string; title: string; occurred_on: string; audience: string; proof: string }> }
  const ids = (rows || []).map(r => r.id)
  const { data: cg } = ids.length ? await db.from('milestone_congrats').select('milestone_id').in('milestone_id', ids) : { data: [] as Array<{ milestone_id: string }> }
  return NextResponse.json({
    ready: !!dates, student: viewer.student, today: istDate(),
    dates: dates ?? EMPTY_DATES,
    due: mine.cards, celebrating,
    shared: (rows || []).map(r => ({
      ...r, congrats: (cg || []).filter(c => c.milestone_id === r.id).length,
      link: r.kind !== 'birthday' && r.audience === 'everyone' ? `${NATIONAL_ORIGIN}/milestone/${r.id}` : null,
    })),
    careerFirsts: viewer.student ? [...CAREER_FIRSTS.filter(t => t.students), ...CAREER_FIRSTS.filter(t => !t.students)] : CAREER_FIRSTS,
    treatments: PROUD_TREATMENTS.map(t => ({ key: t.key, label: t.label, canVerify: !!t.specialty })),
    periods: PROUD_PERIODS,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
