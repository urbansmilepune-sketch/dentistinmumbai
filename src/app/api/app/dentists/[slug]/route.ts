/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// GET /api/app/dentists/<slug>  (4 Dec 2026)
// A dentist's profile inside the app, so tapping a name no longer opens the
// website: name, line, numbers, follow state and their latest cases.
// Same numbers as the public profile (loadExpertProfile). Never returns
// phone numbers or emails.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { loadExpertProfile, expertHeadline } from '@/lib/expertProfile'
import { cityNameOf } from '@/lib/national'
import { isStudent, personName, studentLine } from '@/lib/student'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { loadBlockedIds } from '@/lib/blocks'
import { messagesEnabled } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { slug } = await params
  const loaded = await loadExpertProfile(decodeURIComponent(slug).slice(0, 120))
  if (!loaded) return fail('This dentist is not on DentistIn any more.', 404)
  const d = loaded.dentist
  const blocked = await loadBlockedIds(db, me.id)
  if (blocked.has(d.id)) return fail('You blocked this dentist.', 404)

  const [followRes, casesRes, followingCountRes] = await Promise.all([
    db.from('dentist_follows').select('id').eq('follower_id', me.id).eq('following_id', d.id).limit(1),
    db.from('cases').select('id, title, specialty, comment_count, like_count, created_at')
      .eq('dentist_id', d.id).eq('status', 'approved').order('created_at', { ascending: false }).limit(20),
    db.from('dentist_follows').select('id', { count: 'exact', head: true }).eq('follower_id', d.id),
  ])
  const caseRows = (casesRes.data || []) as any[]
  const photos = new Map<string, string>()
  if (caseRows.length) {
    const { data } = await db.from('case_photos').select('case_id, url, display_order')
      .in('case_id', caseRows.map(c => c.id)).order('display_order', { ascending: true })
    for (const p of (data || []) as any[]) if (!photos.has(p.case_id)) photos.set(p.case_id, p.url)
  }
  const student = isStudent(d)
  const city = cityNameOf(d.city)
  const line = student ? studentLine(d) : [expertHeadline(d, loaded.topSpecialties), d.clinic_name].filter(Boolean).join(' · ')

  return NextResponse.json({
    id: d.id, slug: d.slug, name: personName(d.name, d), photo: d.profile_photo || null,
    line, city, student, verified: !!d.is_verified && !student,
    qualifications: student ? null : d.qualifications || null,
    bio: typeof d.bio === 'string' ? d.bio.slice(0, 600) : null,
    skills: Array.isArray(d.top_skills) ? d.top_skills.slice(0, 5) : [],
    stats: { cases: loaded.caseCount, followers: loaded.followerCount, following: followingCountRes.count ?? 0, helpful: loaded.helpfulCount },
    following: !!(followRes.data || []).length,
    self: d.id === me.id,
    canMessage: messagesEnabled() && d.id !== me.id,
    cases: caseRows.map(c => ({
      id: c.id, title: c.title, specialty: getSpecialty(c.specialty)?.label || null,
      replies: c.comment_count || 0, likes: c.like_count || 0, createdAt: c.created_at, photo: photos.get(c.id) || null,
    })),
    webUrl: `https://dentistinindia.in/professional/${d.slug}`,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
