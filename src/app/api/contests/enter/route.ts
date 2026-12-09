// GET  /api/contests/enter?type=  can I enter + my cases that can enter
// POST /api/contests/enter        { type, caseId } or { type, photoUrl, caption, consent }, optional gender
// DentistIn Contests (5 Dec 2026, src/lib/contests.ts).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { contestsEnabled, contestTypes, currentContest, eligibilityOf, enterableCases, enterContest, entryOpenness, GENDERS, monthLabel } from '@/lib/contests'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!contestsEnabled()) return NextResponse.json({ enabled: false }, { headers: NO_STORE })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const { ready, types } = await contestTypes(db)
  if (!ready || !types.length) return NextResponse.json({ enabled: false }, { headers: NO_STORE })
  const type = types.find(t => t.slug === request.nextUrl.searchParams.get('type')) || types[0]
  const contest = await currentContest(type.slug, db)
  const [eligibility, cases] = await Promise.all([
    eligibilityOf(viewer.id, db),
    contest && type.submission === 'case' ? enterableCases(viewer.id, contest, db) : Promise.resolve([]),
  ])
  return NextResponse.json({
    enabled: true,
    types: types.map(t => ({ slug: t.slug, name: t.name, submission: t.submission })),
    type: { slug: type.slug, name: type.name, submission: type.submission, reward: type.reward_text },
    month: contest ? monthLabel(contest.month) : null,
    // After the 25th (weekly challenge on) an entry counts for this week only.
    entriesOpen: entryOpenness(contest).open,
    weekOnly: entryOpenness(contest).weekOnly,
    eligibility, cases, genders: GENDERS,
  }, { headers: NO_STORE })
}

export async function POST(request: NextRequest) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || typeof b.type !== 'string') return NextResponse.json({ error: 'Pick a contest.' }, { status: 400 })
  const str = (v: unknown) => (typeof v === 'string' ? v : null)
  const res = await enterContest(viewer.id, {
    type: b.type, caseId: str(b.caseId), photoUrl: str(b.photoUrl), caption: str(b.caption), gender: str(b.gender), consent: b.consent === true,
  })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, entryId: res.entryId })
}
