// GET /api/app/together  (React Native app, 7 Dec 2026)
// One call for the app's "Today" cards and the Together hub: the 2-minute
// brief, what's waiting for you, my milestone today, colleagues celebrating,
// the next Case Night (when within 7 days), seniors' latest cases, and which
// features are switched on. Same loaders as the dentistinindia.in home.
import { NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { loadDailyBrief } from '@/lib/dailyBrief'
import { loadWaiting } from '@/lib/waitingForYou'
import { loadHomeMilestones } from '@/lib/milestones'
import { loadNextNight, startsWithin, nightWhen, nightState } from '@/lib/caseNights'
import { loadSeniorCases } from '@/lib/seniors'
import { reviewYear } from '@/lib/yearReview'
import { communitiesEnabled } from '@/lib/communities'
import { mdsEnabled } from '@/lib/mdsDaily'
import { appCaseId, appTextPath } from '@/lib/appLinks'
import { lastWeekWinners } from '@/lib/contests'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  // The website picks the specialty from the dentist's feed; the app keeps it simple.
  const spec: string | null = null
  const brief = await loadDailyBrief({ id: viewer.id, specialty: spec }, db).catch(() => null)
  const [waiting, next, seniorCases, milestones, weekBest] = await Promise.all([
    loadWaiting({ id: viewer.id, city: viewer.city, specialty: spec, skipCaseId: brief?.question?.kind === 'case' ? brief.question.id : null }, db).catch(() => []),
    loadNextNight(viewer.id, db).catch(() => ({ enabled: false, night: null })),
    loadSeniorCases({ limit: 3, excludeId: viewer.id }, db).catch(() => []),
    loadHomeMilestones({ id: viewer.id, city: viewer.city }).catch(() => null),
    // Weekly challenge (9 Dec 2026): last week's winners, 7 days on Home.
    lastWeekWinners(db).catch(() => []),
  ])
  const night = next.night && startsWithin(next.night, 7) ? next.night : null
  const year = reviewYear()
  return NextResponse.json({
    student: viewer.student,
    brief: brief ? {
      date: brief.date, dateLabel: brief.dateLabel,
      caseItem: brief.caseItem ? { ...brief.caseItem, id: appCaseId(brief.caseItem.href) } : null,
      tip: { ...brief.tip, caseId: appCaseId(brief.tip.href) },
      question: brief.question,
    } : null,
    waiting: waiting.map(w => ({ ...w, href: appTextPath(w.href) })),
    milestones: milestones ? {
      ready: milestones.mine.ready, noDates: milestones.mine.noDates,
      cards: milestones.mine.cards, celebrating: milestones.celebrating,
    } : null,
    caseNight: night ? { ...night, when: nightWhen(night.startsAt), state: nightState(night) } : null,
    seniorCases: seniorCases.map(c => ({ ...c, caseId: appCaseId(c.href) })),
    yearCard: year.showCard ? year.year : null,
    communities: communitiesEnabled(),
    // Daily MDS Question tile (12 Dec 2026). Older app builds ignore it.
    mds: mdsEnabled(),
    contests: process.env.CONTESTS_ENABLED === 'true',
    weekBest: weekBest.map(w => ({
      entryId: w.entryId, typeName: w.typeName.replace(/of the Month/i, 'of the Week'), weekLabel: w.weekLabel,
      name: w.name, slug: w.slug, cityName: w.cityName, photo: w.photo, title: w.title, likes: w.likes,
      mine: w.dentistId === viewer.id, caseId: appCaseId(w.caseHref),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
