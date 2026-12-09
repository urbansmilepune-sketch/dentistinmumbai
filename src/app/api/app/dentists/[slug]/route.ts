/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// GET /api/app/dentists/<slug>  (4 Dec 2026)
// A dentist's profile inside the app, so tapping a name no longer opens the
// website: name, line, numbers, follow state and their latest cases.
// Same numbers as the public profile (loadExpertProfile). Never returns
// emails, and returns the phone only when the dentist turned it on in
// What Others See (src/lib/networkPrivacy.ts).
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { loadExpertProfile, expertHeadline } from '@/lib/expertProfile'
import { cityNameOf } from '@/lib/national'
import { isStudent, personName, studentLine } from '@/lib/student'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { loadBlockedIds } from '@/lib/blocks'
import { messagesEnabled, messageRuleFor } from '@/lib/dentistMessages'
import { readPrivacy, timingLines } from '@/lib/networkPrivacy'
import { topicLabel } from '@/lib/postTopics'
import { canSeeOpenToWork, otwViewer } from '@/lib/openToWorkPrivacy'
import { profileBadges } from '@/lib/profileBadges'
import { loadTeacherTags } from '@/lib/batch'
import { profileCredit } from '@/lib/communities'
import { getDentistPublishedArticles } from '@/lib/publicArticles'
import { cityDomainOf } from '@/lib/national'
import { loadTaggedIn } from '@/lib/tags'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { slug } = await params
  // "me" (7 Dec 2026): alerts like "thanked you" link to /professional/me.
  const want = decodeURIComponent(slug).slice(0, 120)
  const loaded = await loadExpertProfile(want === 'me' ? me.slug : want)
  if (!loaded) return fail('This dentist is not on DentistIn any more.', 404)
  const d = loaded.dentist
  // Blocking (4 Dec 2026): if they blocked you, their profile is gone for
  // you. If you blocked them, you get just enough to unblock.
  const { data: theirBlock } = await db.from('dentist_blocks').select('blocker_id').eq('blocker_id', d.id).eq('blocked_id', me.id).limit(1)
  if ((theirBlock || []).length) return fail('This profile isn’t available.', 404)
  const blocked = await loadBlockedIds(db, me.id)
  if (blocked.has(d.id)) {
    return NextResponse.json({
      id: d.id, slug: d.slug, name: personName(d.name, d), photo: null, line: '', city: cityNameOf(d.city), student: isStudent(d), verified: false,
      qualifications: null, bio: null, skills: [], stats: { cases: 0, followers: 0, following: 0, helpful: 0 }, showCounts: false,
      following: false, self: false, canMessage: false, messageNote: null, blockedByMe: true, hidden: { cases: true, posts: true },
      cases: [], posts: [], webUrl: `https://dentistinindia.in/professional/${d.slug}`,
    }, { headers: { 'Cache-Control': 'no-store' } })
  }

  // What Others See (4 Dec 2026): the dentist's own choices. Your own
  // profile shows the same, so it works as a preview.
  const pv = readPrivacy(d.network_privacy)
  const self = d.id === me.id
  const [followRes, casesRes, followingCountRes, areaRes, ruleRes, postsRes] = await Promise.all([
    db.from('dentist_follows').select('id').eq('follower_id', me.id).eq('following_id', d.id).limit(1),
    !pv.cases ? Promise.resolve({ data: [] }) : db.from('cases').select('id, title, specialty, comment_count, like_count, created_at')
      .eq('dentist_id', d.id).eq('status', 'approved').order('created_at', { ascending: false }).limit(20),
    db.from('dentist_follows').select('id', { count: 'exact', head: true }).eq('follower_id', d.id),
    d.area_id ? db.from('areas').select('name').eq('id', d.area_id).maybeSingle() : Promise.resolve({ data: null }),
    self || !messagesEnabled() ? Promise.resolve({ allowed: true, note: '' }) : messageRuleFor(db, d.id, me.id),
    !pv.posts ? Promise.resolve({ data: [] }) : db.from('network_posts').select('id, body, topic, reply_count, created_at')
      .eq('dentist_id', d.id).eq('status', 'live').order('created_at', { ascending: false }).limit(10)
      .then(r => r.error ? { data: [] } : r),
  ])
  const caseRows = (casesRes.data || []) as any[]
  const photos = new Map<string, string>()
  if (caseRows.length) {
    const { data } = await db.from('case_photos').select('case_id, url, display_order')
      .in('case_id', caseRows.map(c => c.id)).order('display_order', { ascending: true })
    for (const p of (data || []) as any[]) if (!photos.has(p.case_id)) photos.set(p.case_id, p.url)
  }
  const student = isStudent(d)
  const otw = await otwViewer(db, me.id)
  const city = cityNameOf(d.city)
  const line = student ? studentLine(d) : [expertHeadline(d, loaded.topSpecialties), pv.clinic ? d.clinic_name : null].filter(Boolean).join(' · ')

  // Profile details (4 Dec 2026): before this only the bio and skills showed,
  // and most dentists have neither, so the screen looked like just a feed.
  const list = (v: unknown, n: number) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()))].slice(0, n) : []
  const area = (areaRes.data as { name?: string } | null)?.name || (typeof d.sub_area === 'string' && d.sub_area.trim()) || null
  const details = {
    clinic: student || !d.clinic_name || !pv.clinic ? null : d.clinic_name,
    area: student || !pv.clinic ? null : area,
    experience: !student && pv.experience && typeof d.experience_years === 'number' && d.experience_years > 0 ? d.experience_years : null,
    degree: student || !pv.experience ? null : (typeof d.degree === 'string' && d.degree.trim()) || null,
    timings: student || !pv.timings ? [] : timingLines(d.working_hours),
    fee: !student && pv.fees && typeof d.consultation_fee === 'number' && d.consultation_fee > 0 ? d.consultation_fee : null,
    phone: !student && pv.phone ? (String(d.whatsapp || d.phone || '').replace(/[^\d+]/g, '') || null) : null,
    specialties: student ? [] : list(d.specialties, 6),
    languages: list(d.languages, 6),
    college: student ? d.college || null : null,
    // Private since 4 Dec 2026 (src/lib/openToWorkPrivacy.ts): clinic owners only.
    openToWork: !student && canSeeOpenToWork(d, otw) ? { roles: list(d.open_to_work_roles, 4), place: d.open_to_work_place || null } : null,
    memberSince: d.network_claimed_at || d.created_at || null,
  }

  // Fuller profile (7 Dec 2026), same sections as the website profile:
  // thank-you notes, teachers, communities, badges, what they do most,
  // articles for patients, publications and hospital affiliations.
  const [community, teacherTags, articles, taggedIn] = await Promise.all([
    profileCredit(d.id).catch(() => null),
    loadTeacherTags(d.id).catch(() => ({ enabled: false, myTeachers: [], trained: [] })),
    student ? Promise.resolve([]) : getDentistPublishedArticles(d.id).catch(() => []),
    // Tag Colleagues (9 Dec 2026): cases and posts colleagues tagged them in.
    loadTaggedIn(db, d.id, { own: self, limit: 12 }),
  ])
  const helpfulAll = loaded.helpfulCount + (community?.helpful || 0)
  const badges = await profileBadges(d, loaded.topSpecialties, student, helpfulAll)
  const domain = cityDomainOf(d.city)
  const text = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim().slice(0, 1500) : null
  const more = {
    trust: pv.counts ? [
      { n: loaded.helpedCount, label: loaded.helpedCount === 1 ? 'colleague says they helped them' : 'colleagues say they helped them' },
      { n: loaded.followupCount, label: 'cases checked again after treatment' },
      { n: loaded.likeCount, label: 'likes from other dentists' },
    ].filter(x => x.n > 0) : [],
    badges: badges.map(b => ({ label: b.label, sub: b.sub, bg: b.bg, color: b.color })),
    communities: (community?.roles || []).map(r => ({ slug: r.slug, name: r.name, role: r.role, members: r.members })),
    thanks: loaded.thankNotes.map((t: any) => ({ id: t.id, note: t.note, at: t.at, from: { name: t.from.name, slug: t.from.slug, photo: t.from.photo } })),
    trained: teacherTags.enabled ? teacherTags.trained.map((t: any) => ({ id: t.id, note: t.note || null, name: t.student.name, slug: t.student.slug, photo: t.student.photo })) : [],
    teachers: teacherTags.enabled ? teacherTags.myTeachers.map((t: any) => t.teacher
      ? { id: t.id, name: t.teacher.name, slug: t.teacher.slug, photo: t.teacher.photo }
      : { id: t.id, name: t.teacherName || 'Teacher', slug: null, photo: null }) : [],
    doesMost: loaded.topSpecialties.map(s => ({ label: getSpecialty(s.slug)?.label || s.slug, count: s.count })),
    articles: domain ? (articles as any[]).slice(0, 5).map(a => ({ title: a.title, url: `https://${domain}/dentist/${d.slug}/articles/${a.slug}` })) : [],
    publications: text(d.publications),
    hospitalAffiliations: text(d.hospital_affiliations),
    tagged: taggedIn.map(t => ({ tagId: t.tagId, kind: t.kind, id: t.id, title: t.title, by: t.by.name, pending: t.pending, hidden: t.hidden })),
  }

  return NextResponse.json({
    details, more,
    id: d.id, slug: d.slug, name: personName(d.name, d), photo: pv.photo ? d.profile_photo || null : null,
    line, city, student, verified: !!d.is_verified && !student,
    qualifications: student || !pv.experience ? null : d.qualifications || null,
    bio: typeof (d.professional_bio || d.bio) === 'string' ? String(d.professional_bio || d.bio).slice(0, 600) : null,
    skills: Array.isArray(d.top_skills) ? d.top_skills.slice(0, 5) : [],
    // Counts off: zeros, so app builds from before 4 Dec 2026 don't break;
    // newer builds hide the row when showCounts is false.
    stats: pv.counts ? { cases: loaded.caseCount, followers: loaded.followerCount, following: followingCountRes.count ?? 0, helpful: loaded.helpfulCount } : { cases: 0, followers: 0, following: 0, helpful: 0 },
    showCounts: pv.counts,
    hidden: { cases: !pv.cases, posts: !pv.posts },
    following: !!(followRes.data || []).length,
    self,
    canMessage: messagesEnabled() && !self && ruleRes.allowed,
    blockedByMe: false,
    messageNote: messagesEnabled() && !self && !ruleRes.allowed ? ruleRes.note : null,
    cases: caseRows.map(c => ({
      id: c.id, title: c.title, specialty: getSpecialty(c.specialty)?.label || null,
      replies: c.comment_count || 0, likes: c.like_count || 0, createdAt: c.created_at, photo: photos.get(c.id) || null,
    })),
    posts: ((postsRes.data || []) as any[]).map(p => ({
      id: p.id, body: typeof p.body === 'string' ? p.body.slice(0, 160) : '', topic: topicLabel(p.topic) || null,
      replies: p.reply_count || 0, createdAt: p.created_at,
    })),
    webUrl: `https://dentistinindia.in/professional/${d.slug}`,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
