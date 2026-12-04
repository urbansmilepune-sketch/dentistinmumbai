// GET /api/app/week  (React Native app, Phase 4, Dec 2026)
// "Your Week", the same as dentistinindia.in/week: counts against last week,
// your most-viewed case, and everyone who viewed your cases, followed you,
// liked or replied in the last 7 days, with whether you follow them back.
import { NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { touchNetworkSeen } from '@/lib/networkAlerts'
import { getOrCreateInviteCode, loadInviteStats } from '@/lib/invites'
import { inviteMessage, loadWeek, type WeekPerson } from '@/lib/weeklyActivity'
import { NATIONAL_ORIGIN } from '@/config/cities'

export const dynamic = 'force-dynamic'

const caseRef = (href: string | null) => href ? href.replace(/^\/cases\//, '') : null

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const [week, code] = await Promise.all([loadWeek(viewer.id, db), getOrCreateInviteCode(viewer.id)])
  const invite = code ? await loadInviteStats(viewer.id, code) : null
  const inviteLink = code ? `${NATIONAL_ORIGIN}/invite/${code}` : null
  await touchNetworkSeen(viewer.id, db)

  const lists = { viewed: week.viewers, followed: week.followers, liked: week.likers, replied: week.repliers }
  const ids = Array.from(new Set(Object.values(lists).flat().map(p => p.id)))
  const iFollow = new Set<string>()
  if (ids.length) {
    const { data } = await db.from('dentist_follows').select('following_id').eq('follower_id', viewer.id).in('following_id', ids)
    for (const r of (data || []) as Array<{ following_id: string }>) iFollow.add(r.following_id)
  }
  const person = (p: WeekPerson) => ({ id: p.id, name: p.name, slug: p.slug, photo: p.photo, line: p.line, at: p.at, caseTitle: p.caseTitle, caseId: caseRef(p.caseHref), snippet: p.snippet, following: iFollow.has(p.id) })
  return NextResponse.json({
    label: week.label, now: week.now, prev: week.prev, good: week.good, isNew: week.isNew,
    topCase: week.topCase ? { title: week.topCase.title, id: caseRef(week.topCase.href), views: week.topCase.views } : null,
    privateViewers: week.privateViewers,
    viewed: lists.viewed.map(person), followed: lists.followed.map(person), liked: lists.liked.map(person), replied: lists.replied.map(person),
    invite: inviteLink ? { link: inviteLink, message: inviteMessage(week, inviteLink), joined: invite?.joined ?? 0 } : null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
