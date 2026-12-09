/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows with optional SQL columns, same as the website case page */
// GET /api/app/cases/[id]  (React Native app, Dec 2026)
// One case for the app's case screen: text, photos, the discussion and the
// viewer's like / save / follow state. Same access rules as the website's
// case page (src/app/cases/[id]/page.tsx):
// - approved cases: any signed-in dentist
// - in review (pending): signed-in dentists
// - rejected / sent back: the author only
// - a case by someone the viewer blocked: hidden
// [id] is the case UUID or the readable slug (alerts carry slugs).

import { NextRequest, NextResponse, after } from 'next/server'
import { viewerThanked } from '@/lib/thanks'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { getOrCreateInviteCode } from '@/lib/invites'
import { caseSlug, isCaseUuid, shortIdFromSlug, uuidRangeForShortId } from '@/lib/caseSlug'
import { loadBlockedIds } from '@/lib/blocks'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { isStudent, personName, studentLine } from '@/lib/student'
import { expertHeadline } from '@/lib/expertProfile'
import { recordCaseView } from '@/lib/weeklyActivity'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { shownPhoto } from '@/lib/networkPrivacy'
import { loadTags } from '@/lib/tags'
import { parseCaseVideo } from '@/lib/caseVideo'

export const dynamic = 'force-dynamic'

const SELECT = '*, dentists!dentist_id(id, name, slug, clinic_name, city, profile_photo, network_privacy, is_verified, account_type, student_course, student_branch, college, study_year)'

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)

  let row: any = null
  if (isCaseUuid(id)) {
    const { data } = await db.from('cases').select(SELECT).eq('id', id).maybeSingle()
    row = data
  } else {
    const short = shortIdFromSlug(id)
    if (short) {
      const { from, to } = uuidRangeForShortId(short)
      const { data } = await db.from('cases').select(SELECT).gte('id', from).lte('id', to).limit(20)
      const rows = (data || []) as any[]
      row = rows.find(r => caseSlug({ id: r.id, title: r.title, city: r.dentists?.city }) === id) || (rows.length === 1 ? rows[0] : null)
    }
  }
  if (!row) return fail('This case was removed.', 404)

  const isAuthor = row.dentist_id === me.id
  const inReview = row.status === 'pending'
  if (row.status !== 'approved' && !inReview && !isAuthor) return fail('This case was removed.', 404)

  const blocked = await loadBlockedIds(db, me.id)
  if (blocked.has(row.dentist_id) && !isAuthor) {
    return NextResponse.json({ hidden: true, authorName: drName(row.dentists?.name) }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const [photosRes, commentsRes, likeRes, saveRes, followRes, viewerRes] = await Promise.all([
    db.from('case_photos').select('id, url, kind, caption, display_order, months_after').eq('case_id', row.id).order('display_order'),
    db.from('case_comments')
      .select('*, dentist:dentist_id(name, slug, city, specialties, top_skills, clinic_name, profile_photo, network_privacy, is_verified, account_type, student_course, student_branch, college, study_year)')
      .eq('case_id', row.id).order('created_at', { ascending: true }).limit(200),
    db.from('case_likes').select('id').eq('case_id', row.id).eq('dentist_id', me.id).maybeSingle(),
    db.from('case_saves').select('id').eq('case_id', row.id).eq('dentist_id', me.id).maybeSingle(),
    isAuthor ? Promise.resolve({ data: null }) : db.from('dentist_follows').select('id').eq('follower_id', me.id).eq('following_id', row.dentist_id).maybeSingle(),
    db.from('dentists').select('is_verified, is_active, account_type').eq('id', me.id).maybeSingle(),
  ])

  // Blocked dentists' replies are dropped; answers under them move up.
  const raw = (commentsRes.data || []) as any[]
  const hiddenIds = new Set(raw.filter(c => blocked.has(c.dentist_id)).map(c => c.id as string))
  const visible = raw.filter(c => !hiddenIds.has(c.id)).map(c => (c.parent_id && hiddenIds.has(c.parent_id) ? { ...c, parent_id: null } : c))
  const helpfulBy = new Map<string, string[]>()
  if (visible.length) {
    const { data: marks, error } = await db.from('case_comment_helpful').select('comment_id, dentist_id').in('comment_id', visible.map(c => c.id))
    if (!error) for (const m of (marks || []) as Array<{ comment_id: string; dentist_id: string }>) {
      helpfulBy.set(m.comment_id, [...(helpfulBy.get(m.comment_id) || []), m.dentist_id])
    }
  }
  // Say Thanks (7 Dec 2026): which replies I already thanked.
  const thanked = visible.length ? await viewerThanked(me.id, { caseCommentIds: visible.filter(c => c.dentist_id !== me.id).map(c => c.id as string) }, db) : new Set<string>()
  // Tag Colleagues (9 Dec 2026): tagged on the case, @mentions in replies.
  const [caseTags, mentionTags] = await Promise.all([
    loadTags(db, 'case', [row.id], me.id),
    loadTags(db, 'case_comment', visible.map(c => c.id as string), me.id),
  ])
  const comments = visible.map(c => {
    const d = c.dentist
    const who = helpfulBy.get(c.id) || []
    return {
      id: c.id as string,
      parentId: (c.parent_id as string | null) ?? null,
      body: String(c.content || ''),
      kind: (c.kind as string) || 'comment',
      createdAt: c.created_at as string,
      edited: !!c.edited_at,
      mine: c.dentist_id === me.id,
      byAuthor: c.dentist_id === row.dentist_id,
      helpful: who.length,
      markedByMe: who.includes(me.id),
      markedByAuthor: who.includes(row.dentist_id),
      thankedByMe: thanked.has(c.id as string),
      mentions: mentionTags.get(c.id as string) || [],
      author: {
        id: c.dentist_id as string,
        name: personName(d?.name, d),
        slug: (d?.slug as string) || '',
        photo: shownPhoto(d),
        verified: !!d?.is_verified && !isStudent(d),
        student: isStudent(d),
        line: !d ? '' : isStudent(d) ? `Student · ${studentLine(d)}` : [expertHeadline(d, []), d.clinic_name, cityNameOf(d.city)].filter(Boolean).join(' · '),
      },
    }
  })

  if ((row.status === 'approved' || inReview) && !isAuthor) {
    db.from('cases').update({ view_count: (row.view_count || 0) + 1 }).eq('id', row.id).then(() => {}, () => {})
    after(() => recordCaseView(row.id, me.id, row.dentist_id))
  }

  const spec = getSpecialty(row.specialty)
  const a = row.dentists
  const slug = caseSlug({ id: row.id, title: row.title, city: a?.city })
  const shortCase = String(row.id).replace(/-/g, '').slice(0, 8).toLowerCase()
  const inviteCode = row.status === 'approved' ? await getOrCreateInviteCode(me.id).catch(() => null) : null
  const showNotes = !row.is_private_notes || isAuthor
  return NextResponse.json({
    id: row.id as string,
    slug,
    // Short link with the viewer's invite code (9 Dec 2026), and the share
    // card picture, which carries the dentistIN logo, link and QR code.
    shareUrl: `${NATIONAL_ORIGIN}/case/${shortCase}${inviteCode ? `?ref=${encodeURIComponent(inviteCode)}` : ''}`,
    cardUrl: `${NATIONAL_ORIGIN}/api/og/case/${slug}?format=story`,
    status: row.status as string,
    sentBack: row.status === 'rejected' && !!row.sent_back_at,
    // Why our team sent it back: shown to the author only.
    rejectedReason: isAuthor ? (row.rejected_reason ?? null) : null,
    title: String(row.title || ''),
    question: (row.question as string) || null,
    specialty: row.specialty as string,
    specialtyLabel: spec?.label || null,
    specialtyColor: spec?.color || '#1877F2',
    specialtyBg: spec?.bg || '#D9EDFB',
    complexity: Number(row.complexity || 1),
    createdAt: row.created_at as string,
    author: {
      id: row.dentist_id as string,
      name: personName(a?.name, a),
      slug: (a?.slug as string) || '',
      photo: shownPhoto(a),
      clinic: isStudent(a) ? `Student · ${studentLine(a)}` : (a?.clinic_name as string) || null,
      city: cityNameOf(a?.city),
      verified: !!a?.is_verified && !isStudent(a),
      student: isStudent(a),
    },
    guidedBy: (row.guided_by as string) || null,
    guideDepartment: (row.guide_department as string) || null,
    isAuthor,
    following: !!followRes.data,
    liked: !!likeRes.data,
    saved: !!saveRes.data,
    likes: Number(row.like_count || 0),
    canComment: !!(viewerRes.data?.is_verified || (viewerRes.data as { account_type?: string } | null)?.account_type === 'student') && row.discussion_enabled !== false && (row.status === 'approved' || inReview),
    discussionOn: row.discussion_enabled !== false,
    // Text sections, in the order the website shows them. Empty ones are left out.
    sections: [
      ['Description', row.description],
      ['Chief Complaint', row.chief_complaint],
      ['Medical History', row.medical_history],
      ['Diagnosis', row.diagnosis],
      ['Treatment Plan', row.treatment_plan_detail],
      ['Outcome', row.outcome_summary],
      ['Key Learning', row.key_learning],
      ['Clinical Notes', showNotes ? row.clinical_notes : null],
    ].filter(([, v]) => typeof v === 'string' && v.trim()).map(([label, body]) => ({ label, body: String(body).trim() })),
    facts: [
      row.patient_age != null ? `${row.patient_age} yrs` : null,
      row.patient_gender || null,
      row.num_sittings ? `${row.num_sittings} sittings` : null,
      row.duration_weeks ? `${row.duration_weeks} weeks` : null,
    ].filter(Boolean),
    materials: Array.isArray(row.materials) ? row.materials : [],
    photos: ((photosRes.data || []) as any[]).map(p => ({
      id: p.id as string, url: p.url as string, kind: p.kind as string,
      caption: (p.caption as string) || null, monthsAfter: (p.months_after as number) || null,
    })),
    // Video link (9 Dec 2026): null when none, or before its SQL runs.
    video: parseCaseVideo(row.video_url),
    comments,
    tags: (caseTags.get(row.id) || []).filter(t => t.status === 'live'),
    // The viewer's own tag on this case, for Approve / Remove Me / Hide / Stop.
    myTag: (caseTags.get(row.id) || []).find(t => t.id === me.id) ?? null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
