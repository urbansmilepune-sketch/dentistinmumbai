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

  const [followRes, casesRes, followingCountRes, areaRes] = await Promise.all([
    db.from('dentist_follows').select('id').eq('follower_id', me.id).eq('following_id', d.id).limit(1),
    db.from('cases').select('id, title, specialty, comment_count, like_count, created_at')
      .eq('dentist_id', d.id).eq('status', 'approved').order('created_at', { ascending: false }).limit(20),
    db.from('dentist_follows').select('id', { count: 'exact', head: true }).eq('follower_id', d.id),
    d.area_id ? db.from('areas').select('name').eq('id', d.area_id).maybeSingle() : Promise.resolve({ data: null }),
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

  // Profile details (4 Dec 2026): before this only the bio and skills showed,
  // and most dentists have neither, so the screen looked like just a feed.
  const list = (v: unknown, n: number) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()))].slice(0, n) : []
  const area = (areaRes.data as { name?: string } | null)?.name || (typeof d.sub_area === 'string' && d.sub_area.trim()) || null
  const details = {
    clinic: student || !d.clinic_name ? null : d.clinic_name,
    area: student ? null : area,
    experience: !student && typeof d.experience_years === 'number' && d.experience_years > 0 ? d.experience_years : null,
    degree: student ? null : (typeof d.degree === 'string' && d.degree.trim()) || null,
    specialties: student ? [] : list(d.specialties, 6),
    languages: list(d.languages, 6),
    college: student ? d.college || null : null,
    openToWork: !student && d.open_to_work ? { roles: list(d.open_to_work_roles, 4), place: d.open_to_work_place || null } : null,
    memberSince: d.network_claimed_at || d.created_at || null,
  }

  return NextResponse.json({
    details,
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
