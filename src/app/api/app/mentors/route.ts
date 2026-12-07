// GET /api/app/mentors?topic=  (React Native app, 7 Dec 2026): Find a
// Mentor, as on dentistinindia.in/mentors: open mentors, my requests and
// mentorships, and my own mentor settings. Writes use /api/mentors/*.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { canMentor, loadMentors, loadMyMentorships } from '@/lib/mentors'
import { SPECIALTIES } from '@/lib/dentalSpecialties'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!viewer.is_active) return NextResponse.json({ error: 'Your profile is not active.' }, { status: 403 })
  const t = request.nextUrl.searchParams.get('topic')
  const topic = SPECIALTIES.some(s => s.slug === t) ? t : null
  const db = adminDb()
  const [{ data: me }, { data: myProfile }, list, mine] = await Promise.all([
    db.from('dentists').select('verified_at, is_verified, account_type').eq('id', viewer.id).maybeSingle(),
    db.from('mentor_profiles').select('topics, note, open, max_mentees').eq('dentist_id', viewer.id).maybeSingle(),
    loadMentors({ topic, city: viewer.city, excludeId: viewer.id }, db),
    loadMyMentorships(viewer.id, db),
  ])
  return NextResponse.json({
    enabled: list.enabled,
    eligible: canMentor(me),
    topics: SPECIALTIES.map(s => ({ slug: s.slug, label: s.label })),
    myProfile: myProfile ? { topics: myProfile.topics || [], note: myProfile.note, open: !!myProfile.open, max: myProfile.max_mentees ?? 5 } : null,
    mentors: list.mentors,
    mine,
    asked: mine.filter(m => !m.iAmMentor && (m.status === 'pending' || m.status === 'active')).map(m => m.other.id),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
