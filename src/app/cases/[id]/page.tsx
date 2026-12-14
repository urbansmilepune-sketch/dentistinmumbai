import type { Metadata } from 'next'
import { viewerThanked } from '@/lib/thanks'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { after as afterResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import NationalShell from '@/components/national/NationalShell'
import { getSpecialty } from '@/lib/dentalSpecialties'
import ReportButton from './ReportButton'
import ContentMenu from '@/components/national/ContentMenu'
import { loadBlockedIds } from '@/lib/blocks'
import Comments from './Comments'
import ShareButton from '@/components/national/ShareButton'
import MarkedPhotoButton from '@/components/national/MarkedPhotoButton'
import ProtectedPhoto from '@/components/national/ProtectedPhoto'
import RememberRef from '@/components/RememberRef'
import { getOrCreateInviteCode } from '@/lib/invites'
import { NATIONAL_ORIGIN } from '@/config/cities'
import DentistsOnly from '@/components/national/DentistsOnly'
import CaseVideo from './CaseVideo'
import BeforeAfter from './BeforeAfter'
import FollowUpAdder from './FollowUpAdder'
import ReplacePhotos from './ReplacePhotos'
import LikeButton from './LikeButton'
import FollowButton from '@/components/national/FollowButton'
import { messagesEnabled } from '@/lib/dentistMessages'
import { getViewerDentist, cityNameOf, ui } from '@/lib/national'
import { cleanName, drName } from '@/lib/dentistName'
import { isStudent, personName, studentLine } from '@/lib/student'
import StudentTag from '@/components/national/StudentTag'
import { caseSlug, casePath, isCaseUuid, shortIdFromSlug, uuidRangeForShortId } from '@/lib/caseSlug'
import { summaryText, isIndexableCase, caseSearchTitle } from '@/lib/caseSummary'
import { recordCaseView } from '@/lib/weeklyActivity'
import { expertHeadline } from '@/lib/expertProfile'
import Avatar from '@/components/national/home/Avatar'
import type { AskAnswer } from '@/lib/askDentistIn'
import { loadAskedFor } from '@/lib/opinions'
import AskColleagues from '@/components/national/AskColleagues'
import CaseNightLive from '@/components/national/love2/CaseNightLive'
import { nightForCase } from '@/lib/caseNights'
import { loadTags } from '@/lib/tags'
import TaggedBar from '@/components/national/tags/TaggedBar'

export const dynamic = 'force-dynamic'

// Service role used here because case_photos has RLS that defers to the
// parent case's status; anon clients only see photos for approved cases,
// which is exactly what /cases/[id] needs in the public-read path. But
// when the owner is viewing their own pending case we need to bypass
// that gate too, and the cleanest way is to fetch with the admin client
// and re-check authorization in code.

interface CaseRow {
  id: string
  dentist_id: string
  title: string
  specialty: string
  complexity: number
  description: string | null
  materials: string[] | null
  cost_min: number | null
  cost_max: number | null
  duration_weeks: number | null
  clinical_notes: string | null
  is_private_notes: boolean
  discussion_enabled: boolean
  status: string
  view_count: number
  like_count: number
  comment_count: number
  created_at: string
  // Structured patient-case template — nullable/optional because they're
  // added to the DB out-of-band; a pre-migration row simply omits them.
  patient_age: number | null
  patient_gender: string | null
  chief_complaint: string | null
  medical_history: string | null
  diagnosis: string | null
  treatment_plan_detail: string | null
  num_sittings: number | null
  outcome_summary: string | null
  key_learning: string | null
  patient_satisfaction: string | null
  /** Students' cases: the faculty member who guided the treatment. */
  guided_by?: string | null
  guide_department?: string | null
  dentists: {
    name: string
    slug: string
    clinic_name: string | null
    city: string | null
    email: string
    is_verified: boolean | null
    account_type?: string | null
    student_course?: string | null
    student_branch?: string | null
    college?: string | null
    study_year?: number | null
  } | null
}

interface PhotoRow {
  id: string
  url: string
  kind: 'before' | 'after' | 'xray_before' | 'xray_after'
  caption: string | null
  display_order: number
  months_after?: number | null
}

const KIND_LABEL: Record<PhotoRow['kind'], string> = {
  before: 'Before',
  after: 'After',
  xray_before: 'X-ray · Before',
  xray_after: 'X-ray · After',
}

async function loadCase(id: string): Promise<{ row: CaseRow; photos: PhotoRow[] } | null> {
  const admin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
  // The URL segment is either the old raw UUID (still works, redirected to
  // the slug by the page) or a readable slug ending in the first 8 hex of
  // the id. Select `*` so the query never 400s on the structured-template
  // columns before their out-of-band migration lands; embed the dentist join.
  const select = '*, dentists!dentist_id(name, slug, clinic_name, city, email, is_verified, account_type, student_course, student_branch, college, study_year)'
  let row: CaseRow | null = null
  if (isCaseUuid(id)) {
    const { data } = await admin.from('cases').select(select).eq('id', id).maybeSingle()
    row = (data as unknown as CaseRow) || null
  } else {
    const short = shortIdFromSlug(id)
    if (!short) return null
    const { from, to } = uuidRangeForShortId(short)
    const { data } = await admin.from('cases').select(select).gte('id', from).lte('id', to).limit(20)
    const rows = (data || []) as unknown as CaseRow[]
    // Two cases sharing the same 8-hex start is very unlikely; if it
    // happens, the words in the slug decide which one is meant.
    row = rows.find(r => caseSlug({ id: r.id, title: r.title, city: r.dentists?.city }) === id) || (rows.length === 1 ? rows[0] : null)
  }
  if (!row) return null
  const { data: photos } = await admin.from('case_photos').select('*').eq('case_id', row.id).order('display_order')
  return { row, photos: (photos || []) as PhotoRow[] }
}

function slugFor(row: CaseRow): string {
  return caseSlug({ id: row.id, title: row.title, city: row.dentists?.city })
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const data = await loadCase(id)
  if (!data || data.row.status !== 'approved') {
    return { title: { absolute: 'Case | Dentist In India' }, robots: { index: false, follow: false } }
  }
  const spec = getSpecialty(data.row.specialty)
  const dentistName = data.row.dentists?.name ? personName(data.row.dentists.name, data.row.dentists) : 'a verified dentist'
  const ogTitle = `${data.row.title} by ${dentistName}`
  // The preview is seen by everyone in a WhatsApp group, not just dentists,
  // so it never carries the case text or a clinical photo. The picture is a
  // share card drawn from the title, specialty, city and name only
  // (src/lib/shareCards.tsx).
  const cityName = cityNameOf(data.row.dentists?.city)
  const replies = data.row.comment_count || 0
  const ogDescription = [
    `${spec?.label || 'Clinical'} case${cityName ? ' from ' + cityName : ''}, shared with dentists on DentistIn India.`,
    replies ? `${replies} ${replies === 1 ? 'reply' : 'replies'} from dentists.` : null,
    'See the case on DentistIn India.',
  ].filter(Boolean).join(' ')
  // Search result text (the page itself shows the public summary) can use
  // the summary; the share preview above stays text-free.
  const pageDescription = summaryText(data.row.description, 155) || ogDescription
  const ogUrl = `${NATIONAL_ORIGIN}/cases/${slugFor(data.row)}`
  const ogImage = `${NATIONAL_ORIGIN}/api/og/case/${slugFor(data.row)}`
  return {
    title: { absolute: caseSearchTitle(data.row.title, spec?.label || null, cityName || null) },
    description: pageDescription,
    alternates: { canonical: ogUrl },
    // Approved cases are indexable since 26 Nov 2026: signed-out visitors
    // and Google get a text-only public summary (PublicCaseSummary). Since
    // 13 Dec 2026 only when that summary has 60+ characters (isIndexableCase,
    // same rule as the sitemap).
    robots: isIndexableCase(data.row.description) ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: ogUrl,
      siteName: 'Dentist In India',
      type: 'article',
      images: [{ url: ogImage, width: 1200, height: 630, type: 'image/png', alt: ogTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDescription,
      images: [ogImage],
    },
  }
}

export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await loadCase(id)
  if (!data) notFound()

  // Authorization: approved cases are public; pending cases (in review) are
  // visible to the owner and, since 27 Nov 2026, to signed-in dentists, so
  // a new dentist's first case gets seen right away. Rejected cases are
  // owner-only. Anyone else gets a 404, the same response as a
  // non-existent case, so a case in review can't be enumerated by ID.
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const isOwner = user?.email && data.row.dentists?.email && user.email.toLowerCase() === data.row.dentists.email.toLowerCase()
  const inReview = data.row.status === 'pending'
  const sentBack = data.row.status === 'rejected' && !!(data.row as any).sent_back_at
  const viewer = await getViewerDentist()
  if (data.row.status !== 'approved' && !isOwner && !(inReview && viewer)) notFound()

  // Old raw-ID links (WhatsApp shares, reminders, admin) and links whose
  // title has since been edited go permanently to the current readable
  // URL. Done after the access check so a pending case's title never
  // leaks through a redirect.
  const slug = slugFor(data.row)
  if (id !== slug) permanentRedirect(casePath({ id: data.row.id, title: data.row.title, city: data.row.dentists?.city }))

  // Dentists only: clinical photos and discussion are not shown to
  // patients or to anyone signed out.
  if (!viewer) {
    // Signed out (patients, Google): approved cases get a public text
    // summary that can be indexed. Photos, X-rays, notes and discussion
    // stay dentists-only. The owner previewing a pending case while signed
    // out of the network still gets the sign-in gate.
    if (data.row.status !== 'approved') return <DentistsOnly next={`/cases/${slug}`} title="This case is shared with dentists only" />
    return <PublicCaseSummary row={data.row} slug={slug} photoCount={data.photos.length} />
  }

  // Peer review context: discussion, helpful marks, likes and follows
  // (v1 network, Nov 2026). Service role because the thread joins author rows that anon
  // can't read when the case is pending (owner preview case).
  const adminClient = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  // Identifies the viewer to the Comments component so it can offer the
  // reply box (verified dentists only) and a delete affordance on their own
  // comments. Undefined for signed-out visitors, who get a read-only thread.
  const { data: me } = await adminClient.from('dentists')
    .select('name, slug, city, specialties, top_skills, clinic_name, profile_photo').eq('id', viewer.id).maybeSingle()
  const currentDentist = {
    id: viewer.id, is_verified: viewer.is_verified, student: viewer.student, name: viewer.name,
    slug: (me as any)?.slug || viewer.slug, city: (me as any)?.city || viewer.city,
    photo: (me as any)?.profile_photo || null,
    line: viewer.student ? 'Student' : me ? [expertHeadline(me as any, []), (me as any).clinic_name, cityNameOf((me as any).city)].filter(Boolean).join(' · ') : '',
  }

  // Blocked dentists (store requirement, 1 Dec 2026): a case by someone
  // the viewer blocked is hidden, and so are their replies.
  const blocked = await loadBlockedIds(adminClient, viewer.id)
  if (blocked.has(data.row.dentist_id) && !isOwner) {
    return (
      <NationalShell badge="Case">
        <main style={{ maxWidth: 560, margin: '0 auto', padding: '48px 16px 64px' }}>
          <div style={{ ...ui.card, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h1 style={{ ...ui.h1, fontSize: 22 }}>This case is hidden</h1>
            <p style={ui.sub}>You blocked {drName(data.row.dentists?.name)}, so their cases, posts and comments are hidden for you.</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Link href="/cases" style={ui.btn}>Back to Cases</Link>
              <Link href="/account" style={ui.btnGhost}>Manage Blocked Dentists</Link>
            </div>
          </div>
        </main>
      </NationalShell>
    )
  }

  const { data: commentsRows } = await adminClient
    .from('case_comments')
    .select('*, dentist:dentist_id(name, slug, city, specialties, top_skills, clinic_name, profile_photo, is_verified, account_type, student_course, student_branch, college, study_year)')
    .eq('case_id', data.row.id)
    .order('created_at', { ascending: true })
    .limit(200)

  // Helpful marks (table from the national v1 SQL; empty until it runs).
  // Drop blocked dentists' replies; answers under them move up a level.
  const hiddenIds = new Set((commentsRows || []).filter((c: any) => blocked.has(c.dentist_id)).map((c: any) => c.id as string))
  const visibleRows = (commentsRows || []).filter((c: any) => !hiddenIds.has(c.id))
    .map((c: any) => (c.parent_id && hiddenIds.has(c.parent_id) ? { ...c, parent_id: null } : c))
  const commentIds = visibleRows.map((c: any) => c.id as string)
  const helpfulBy = new Map<string, string[]>()
  if (commentIds.length) {
    const { data: marks, error: marksErr } = await adminClient
      .from('case_comment_helpful').select('comment_id, dentist_id').in('comment_id', commentIds)
    if (!marksErr) {
      for (const m of (marks || []) as Array<{ comment_id: string; dentist_id: string }>) {
        helpfulBy.set(m.comment_id, [...(helpfulBy.get(m.comment_id) || []), m.dentist_id])
      }
    }
  }
  // Say Thanks (6 Dec 2026): replies this dentist has already thanked.
  const thankedIds = commentIds.length ? await viewerThanked(viewer.id, { caseCommentIds: commentIds }, adminClient) : new Set<string>()
  // Evidence notes attached from Ask DentistIn (1 Dec 2026). Empty until
  // the ask_dentistin SQL runs.
  const { data: noteRows, error: notesErr } = await adminClient.from('case_evidence_notes')
    .select('id, question_id, ask_questions:question_id(question, status, answer)')
    .eq('case_id', data.row.id).order('created_at', { ascending: true }).limit(10)
  const evidenceNotes = notesErr ? [] : ((noteRows || []) as any[])
    .map(n => ({ id: n.question_id as string, q: n.ask_questions?.question as string, status: n.ask_questions?.status as string, a: n.ask_questions?.answer as AskAnswer | null }))
    .filter(n => n.status === 'answered' && n.a?.short)

  // Tag Colleagues (9 Dec 2026): who is tagged on the case, @mentions in replies.
  const [caseTags, mentionTags] = await Promise.all([
    loadTags(adminClient, 'case', [data.row.id], viewer.id),
    loadTags(adminClient, 'case_comment', commentIds, viewer.id),
  ])
  const tagsHere = caseTags.get(data.row.id) || []

  const comments = visibleRows.map((c: any) => {
    const who = helpfulBy.get(c.id) || []
    const d = c.dentist
    return {
      ...c,
      parent_id: c.parent_id ?? null,
      // "Prosthodontist · Smile Studio · Pune" under each name.
      dentist: d ? {
        name: d.name, slug: d.slug, city: d.city, is_verified: d.is_verified, photo: d.profile_photo || null,
        student: isStudent(d),
        line: isStudent(d) ? studentLine(d) : [expertHeadline(d, []), d.clinic_name, cityNameOf(d.city)].filter(Boolean).join(' · '),
      } : null,
      kind: c.kind || 'comment',
      helpful_count: who.length,
      viewer_marked: who.includes(viewer.id),
      viewer_thanked: thankedIds.has(c.id),
      asker_marked: who.includes(data.row.dentist_id),
      mentions: mentionTags.get(c.id) || [],
    }
  })

  // Everyone in the discussion other than the case author, for the strip
  // under the header.
  const discussers: Array<{ id: string; name: string; photo: string | null; city: string | null }> = []
  for (const c of comments as any[]) {
    if (c.dentist_id === data.row.dentist_id || !c.dentist || discussers.some(p => p.id === c.dentist_id)) continue
    discussers.push({ id: c.dentist_id, name: c.dentist.student ? cleanName(c.dentist.name) : drName(c.dentist.name), photo: c.dentist.photo, city: cityNameOf(c.dentist.city) })
  }
  const discussCities = Array.from(new Set(discussers.map(p => p.city).filter(Boolean))) as string[]

  // Like and follow state for the viewer (v1 network: likes and follows
  // are back, dentists only).
  const isAuthor = viewer.id === data.row.dentist_id
  const [{ data: myLike }, { data: myFollow }] = await Promise.all([
    adminClient.from('case_likes').select('id').eq('case_id', data.row.id).eq('dentist_id', viewer.id).maybeSingle(),
    isAuthor
      ? Promise.resolve({ data: null })
      : adminClient.from('dentist_follows').select('id').eq('follower_id', viewer.id).eq('following_id', data.row.dentist_id).maybeSingle(),
  ])

  // Bump view_count on an approved case, and save who viewed it for the
  // author's "Your week" card (once per dentist per case per day). The
  // author's own visits count for neither.
  if ((data.row.status === 'approved' || inReview) && !isAuthor) {
    adminClient.from('cases').update({ view_count: (data.row.view_count || 0) + 1 }).eq('id', data.row.id).then(() => {})
    const caseId = data.row.id, authorId = data.row.dentist_id as string, viewerId = viewer.id
    afterResponse(() => recordCaseView(caseId, viewerId, authorId))
  }

  // Ask colleagues for an opinion (1 Dec 2026): the author's panel. Null
  // (hidden) until the opinions SQL runs.
  const canAskColleagues = isAuthor && (data.row.status === 'approved' || inReview) && data.row.discussion_enabled !== false
  const asked = canAskColleagues ? await loadAskedFor(viewer.id, { caseId: data.row.id }) : null
  // Case Night (6 Dec 2026, round 2): a night for this case live now or within 24 hours.
  const night = data.row.status === 'approved' ? await nightForCase(data.row.id, adminClient).catch(() => null) : null
  // The viewer's invite code goes on the link they share, so a dentist who
  // joins from it counts for them (9 Dec 2026).
  const myInviteCode = data.row.status === 'approved' ? await getOrCreateInviteCode(viewer.id).catch(() => null) : null

  const spec = getSpecialty(data.row.specialty)
  const before    = data.photos.filter(p => p.kind === 'before')
  const after     = data.photos.filter(p => p.kind === 'after')
  const xrayBefore = data.photos.filter(p => p.kind === 'xray_before')
  const xrayAfter  = data.photos.filter(p => p.kind === 'xray_after')

  // Before/after slider: prefer the X-ray pair, else the clinical pair.
  // The "after" side is the latest follow-up (highest months_after).
  const latest = (rows: PhotoRow[]) => rows.slice().sort((a, b) => (b.months_after || 0) - (a.months_after || 0) || b.display_order - a.display_order)[0]
  const pair = xrayBefore.length && xrayAfter.length
    ? { before: xrayBefore[0], after: latest(xrayAfter) }
    : before.length && after.length ? { before: before[0], after: latest(after) } : null
  const followUps = [...after, ...xrayAfter].filter(p => p.months_after).sort((a, b) => (a.months_after || 0) - (b.months_after || 0))
  const doneMonths = followUps.map(p => p.months_after as number)
  const question = (data.row as any).question as string | null | undefined

  const showClinicalNotes = !data.row.is_private_notes || isOwner
  const costLine = data.row.cost_min || data.row.cost_max
    ? `₹${(data.row.cost_min ?? 0).toLocaleString('en-IN')}${data.row.cost_max && data.row.cost_max !== data.row.cost_min ? ' – ₹' + data.row.cost_max.toLocaleString('en-IN') : ''}`
    : null

  return (
    <NationalShell badge="Case">
      <RememberRef />
      <main style={{ maxWidth: 980, margin: '0 auto', padding: '32px 20px 64px' }}>
        {/* Status banner for owner-only views */}
        {/* Sent back by admin for new photos (1 Dec 2026): reason + replace. */}
        {isOwner && sentBack && (
          <>
            <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 12, padding: '12px 16px', marginBottom: 16, fontSize: 13, lineHeight: 1.55 }}>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 2 }}>New Photos Needed</div>
              This case is hidden for now.{(data.row as any).rejected_reason ? ` ${(data.row as any).rejected_reason}` : ' Please upload new photos with the patient\u2019s face covered or cropped out.'} Replies and likes are kept.
            </div>
            <ReplacePhotos caseId={data.row.id} photos={data.photos.map(p => ({ id: p.id, url: p.url, kind: p.kind }))} />
          </>
        )}
        {isOwner && !sentBack && data.row.status !== 'approved' && (
          <div style={{ background: data.row.status === 'rejected' ? '#FEE2E2' : '#FEF3C7', border: `1px solid ${data.row.status === 'rejected' ? '#FECACA' : '#FDE68A'}`, color: data.row.status === 'rejected' ? '#991B1B' : '#92400E', borderRadius: 12, padding: '12px 16px', marginBottom: 20, fontSize: 13, fontWeight: 600 }}>
            {data.row.status === 'rejected' ? 'This case was not approved.' : 'In review. Dentists can see and reply to this case now. It goes on your public profile and Google once our team checks it, usually the same day.'}
          </div>
        )}
        {!isOwner && inReview && (
          <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E3A8A', borderRadius: 12, padding: '12px 16px', marginBottom: 20, fontSize: 13, fontWeight: 600 }}>
            New case, in review. Only dentists can see it until our team checks it.
          </div>
        )}

        {/* Header */}
        <header style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            {spec && (
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', padding: '4px 10px', background: spec.bg, color: spec.color, borderRadius: 999 }}>
                {spec.label}
              </span>
            )}
            <span style={{ fontSize: 11, color: '#64748B' }}>
              {'★'.repeat(data.row.complexity)}<span style={{ color: '#CBD5E1' }}>{'★'.repeat(5 - data.row.complexity)}</span>
              <span style={{ marginLeft: 6 }}>{data.row.complexity}/5 complexity</span>
            </span>
          </div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 32, lineHeight: 1.2, color: '#0F1923', marginBottom: 12 }}>
            {data.row.title}
          </h1>
          {data.row.dentists && (
            <div style={{ fontSize: 14, color: '#475569', marginBottom: 16 }}>
              By{' '}
              <Link href={`/professional/${data.row.dentists.slug}`} style={{ color: '#1D4ED8', textDecoration: 'none', fontWeight: 600 }}>
                {personName(data.row.dentists.name, data.row.dentists)}
              </Link>
              {isStudent(data.row.dentists) && <> <StudentTag style={{ marginLeft: 4 }} /> · {studentLine(data.row.dentists)}</>}
              {!isStudent(data.row.dentists) && data.row.dentists.clinic_name && <> · {data.row.dentists.clinic_name}</>}
              {data.row.dentists.is_verified && !isStudent(data.row.dentists) && <span style={{ marginLeft: 8, fontSize: 11, padding: '2px 8px', background: '#DCFCE7', color: '#166534', borderRadius: 999, fontWeight: 700 }}>✓ Verified</span>}
              {!isAuthor && data.row.dentists.slug && (
                <span style={{ marginLeft: 10, verticalAlign: 'middle' }}>
                  <FollowButton slug={data.row.dentists.slug} initialFollowing={!!myFollow} compact />
                  {messagesEnabled() && (
                    <Link href={`/messages/to/${data.row.dentists.slug}`} style={{ marginLeft: 6, display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '0 12px', borderRadius: 999, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>Message</Link>
                  )}
                </span>
              )}
            </div>
          )}
          {tagsHere.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <TaggedBar tags={tagsHere} meId={viewer.id} byName={drName(data.row.dentists?.name)} what="case" />
            </div>
          )}
          {data.row.guided_by && (
            <div style={{ fontSize: 14, color: '#334155', margin: '-8px 0 16px' }}>
              Guided by <strong>{data.row.guided_by}</strong>{data.row.guide_department ? `, ${data.row.guide_department}` : ''}
            </div>
          )}
          {/* Like (back in v1 network, dentists only) and Share. Likes also on
              cases in review; Share only once approved, because the shared
              link is not open to patients before then. */}
          {(data.row.status === 'approved' || inReview) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <LikeButton caseId={data.row.id} initialLiked={!!myLike} initialCount={data.row.like_count || 0} isOwn={isAuthor} />
              {data.row.status === 'approved' && <ShareButton
                caseId={data.row.id}
                caseTitle={data.row.title}
                dentistName={data.row.dentists?.name || ''}
                caseCity={data.row.dentists?.city}
                dentistId={data.row.dentist_id}
                refCode={myInviteCode}
              />}
            </div>
          )}
        </header>

        {/* "3 dentists from Pune, Mumbai are discussing" with a jump link. */}
        {discussers.length > 0 && (
          <a href="#discussion" style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 14px', marginBottom: 18, textDecoration: 'none', color: '#0F1923', fontSize: 14 }}>
            <span style={{ display: 'inline-flex', flex: 'none' }}>
              {discussers.slice(0, 4).map((p, i) => (
                <span key={p.id} style={{ marginLeft: i ? -8 : 0, borderRadius: '50%', boxShadow: '0 0 0 2px #fff', display: 'inline-flex' }}>
                  <Avatar name={p.name} photo={p.photo} size={28} />
                </span>
              ))}
            </span>
            <span style={{ minWidth: 0 }}>
              <b>{discussers.length} dentist{discussers.length === 1 ? '' : 's'}</b>
              {discussCities.length ? ` from ${discussCities.slice(0, 3).join(', ')}` : ''} {discussers.length === 1 ? 'is' : 'are'} discussing this case
              <span style={{ color: '#1D4ED8', fontWeight: 700 }}> · Read Replies ↓</span>
            </span>
          </a>
        )}

        {/* Structured patient-case template — each block self-hides when it
            has no data, so older cases (and pre-migration rows) still render
            cleanly. Order: intro → pre-op imaging → plan → post-op imaging →
            conclusion. */}
        {question && (
          <section style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 14, padding: 18, marginBottom: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#92400E', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>Question to Other Dentists</div>
            <p style={{ fontSize: 17, fontWeight: 700, color: '#0F1923', margin: 0, lineHeight: 1.45 }}>{question}</p>
          </section>
        )}
        {(data.row as any).patient_consent && (
          <div style={{ fontSize: 13, fontWeight: 600, color: '#047857', marginBottom: 14 }}>✓ Patient consent recorded · face and name removed</div>
        )}
        {pair && (
          <BeforeAfter before={pair.before.url} after={pair.after.url} afterLabel={pair.after.months_after ? `${pair.after.months_after} months` : 'After'} />
        )}
        {(followUps.length > 0 || isOwner) && (
          <section style={{ ...templateCardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ ...templateHeadingStyle, fontSize: 16, marginBottom: 0 }}>Follow-ups</h2>
            {followUps.length === 0 ? (
              <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>No follow-up yet. Cases with a 6 or 12-month X-ray teach the most.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
                {followUps.map(p => (
                  <figure key={p.id} style={{ margin: 0 }}>
                    <ProtectedPhoto src={p.url} alt={`${p.months_after}-month follow-up`} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 10, border: '1px solid #E2E8F0' }} />
                    <figcaption style={{ fontSize: 13, fontWeight: 700, color: '#0F1923', marginTop: 4 }}>{p.months_after} months</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {isOwner && data.row.status === 'approved' && <FollowUpAdder caseId={data.row.id} doneMonths={doneMonths} />}
          </section>
        )}
        <PatientIntroCard row={data.row} />
        <PhotoGroup title="Before Treatment — Clinical Photos" rows={before} />
        <PhotoGroup title="Pre-Treatment X-Ray / OPG" rows={xrayBefore} />
        <DiagnosisCard row={data.row} />
        <PhotoGroup title="After Treatment — Clinical Photos" rows={after.filter(p => !p.months_after)} />
        <PhotoGroup title="Post-Treatment X-Ray / OPG" rows={xrayAfter.filter(p => !p.months_after)} />
        {/* Video link (9 Dec 2026). video_url is there once case-video SQL has run. */}
        {'video_url' in data.row && (data.row.status === 'approved' || inReview || isOwner) && (
          <CaseVideo caseId={data.row.id} url={(data.row as { video_url?: string | null }).video_url ?? null} isOwner={!!isOwner} />
        )}
        <ConclusionCard row={data.row} />

        {evidenceNotes.map(n => (
          <section key={n.id} style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 14, padding: 16, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1D4ED8' }}>Evidence Note · From Ask DentistIn</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#0F1923' }}>{n.q}</div>
            <p style={{ margin: 0, fontSize: 14.5, color: '#334155', lineHeight: 1.55 }}>{n.a!.short}</p>
            <Link href={`/ask/${n.id}`} style={{ fontSize: 13, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>
              {n.a!.sources.length} source{n.a!.sources.length === 1 ? '' : 's'} · read the full answer →
            </Link>
          </section>
        ))}

        {/* Discussion sits right under the case itself (30 Nov 2026), so
            dentists see who answered before the treatment details below. */}
        {asked && <AskColleagues caseId={data.row.id} asked={asked} open={false} />}
        {night && <CaseNightLive night={night} replies={Number((data.row as any).comment_count ?? comments.length)} />}

        {(data.row.status === 'approved' || inReview) && (
          <Comments
            key={night ? `night-${comments.length}` : undefined}
            caseId={data.row.id}
            caseAuthorId={data.row.dentist_id}
            caseAuthorName={personName(data.row.dentists?.name, data.row.dentists)}
            initialComments={comments as any}
            currentDentist={currentDentist}
            discussionEnabled={data.row.discussion_enabled}
            messagesOn={messagesEnabled()}
          />
        )}

        {/* Description */}
        {data.row.description && (
          <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 24, marginBottom: 18 }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923', marginBottom: 10 }}>Treatment</h2>
            <p style={{ fontSize: 15, color: '#475569', lineHeight: 1.75, whiteSpace: 'pre-wrap' }}>{data.row.description}</p>
          </section>
        )}

        {/* Logistics */}
        {(costLine || data.row.duration_weeks) && (
          <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 24, marginBottom: 18, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 18 }}>
            {costLine && (
              <Fact label="Total Cost" value={costLine} />
            )}
            {data.row.duration_weeks && (
              <Fact label="Treatment Duration" value={`${data.row.duration_weeks} week${data.row.duration_weeks === 1 ? '' : 's'}`} />
            )}
          </section>
        )}

        {/* Materials */}
        {data.row.materials && data.row.materials.length > 0 && (
          <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 24, marginBottom: 18 }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F1923', marginBottom: 12 }}>Materials Used</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {data.row.materials.map(m => (
                <span key={m} style={{ fontSize: 12, padding: '4px 10px', background: '#EFF6FF', color: '#1D4ED8', borderRadius: 999, fontWeight: 600 }}>{m}</span>
              ))}
            </div>
          </section>
        )}

        {/* Clinical notes */}
        {data.row.clinical_notes && showClinicalNotes && (
          <section style={{ background: '#F8FAFC', border: '1px dashed #CBD5E1', borderRadius: 14, padding: 24, marginBottom: 18 }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F1923', marginBottom: 10 }}>
              Clinical notes
              {data.row.is_private_notes && (
                <span style={{ marginLeft: 8, fontSize: 11, padding: '2px 8px', background: '#FEF3C7', color: '#92400E', borderRadius: 999, fontWeight: 700 }}>Private</span>
              )}
            </h2>
            <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{data.row.clinical_notes}</p>
          </section>
        )}

        {/* Footer actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
          <span style={{ fontSize: 12, color: '#94A3B8' }}>
            Posted {new Date(data.row.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ReportButton caseId={data.row.id} signedIn={!!user?.email} />
            {!isAuthor && (
              <ContentMenu reportUrl={`/api/cases/${data.row.id}/report`} what="case" authorId={data.row.dentist_id} authorName={data.row.dentists?.name} reloadOnBlock label="Report or Block" />
            )}
          </span>
        </div>
      </main>
    </NationalShell>
  )
}

// Card + heading styles shared by the structured-template sections and the
// photo groups (module scope so the helper components below can use them).
const templateCardStyle: React.CSSProperties = {
  background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 24, marginBottom: 18,
}
const templateHeadingStyle: React.CSSProperties = {
  fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923', marginBottom: 14,
}

// A single photo group (one kind), rendered only when it has photos. Each
// image shows its caption underneath. Saving goes through "Save or Share
// Photo", which gives the copy with the dentistIN mark (9 Dec 2026).
function PhotoGroup({ title, rows }: { title: string; rows: PhotoRow[] }) {
  if (rows.length === 0) return null
  return (
    <section style={templateCardStyle}>
      <h2 style={{ ...templateHeadingStyle, fontSize: 16, marginBottom: 12 }}>{title}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
        {rows.map(r => (
          <figure key={r.id} style={{ margin: 0 }}>
            <ProtectedPhoto src={r.url} alt={r.caption || title} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 10, border: '1px solid #E2E8F0' }} />
            {r.caption && <figcaption style={{ fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 1.5 }}>{r.caption}</figcaption>}
            <MarkedPhotoButton src={`case:${r.id}`} />
          </figure>
        ))}
      </div>
    </section>
  )
}

function LabeledText({ label, text }: { label: string; text: string }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#94A3B8', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 6 }}>{label}</div>
      <p style={{ fontSize: 15, color: '#475569', lineHeight: 1.7, whiteSpace: 'pre-wrap', margin: 0 }}>{text}</p>
    </div>
  )
}

// Section 1 — patient introduction (👤). Hidden entirely when empty.
function PatientIntroCard({ row }: { row: CaseRow }) {
  if (!row.patient_age && !row.patient_gender && !row.chief_complaint && !row.medical_history) return null
  const hasText = !!(row.chief_complaint || row.medical_history)
  return (
    <section style={templateCardStyle}>
      <h2 style={templateHeadingStyle}>👤 Patient Introduction</h2>
      {(row.patient_age || row.patient_gender) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 18, marginBottom: hasText ? 18 : 0 }}>
          {row.patient_age ? <Fact label="Age" value={`${row.patient_age} years`} /> : null}
          {row.patient_gender ? <Fact label="Gender" value={row.patient_gender} /> : null}
        </div>
      )}
      {row.chief_complaint && <LabeledText label="Chief Complaint" text={row.chief_complaint} />}
      {row.medical_history && <LabeledText label="Medical History" text={row.medical_history} />}
    </section>
  )
}

// Section 3 — diagnosis & treatment plan (🔬).
function DiagnosisCard({ row }: { row: CaseRow }) {
  if (!row.diagnosis && !row.treatment_plan_detail && !row.num_sittings) return null
  return (
    <section style={templateCardStyle}>
      <h2 style={templateHeadingStyle}>🔬 Diagnosis &amp; treatment plan</h2>
      {row.diagnosis && <LabeledText label="Diagnosis" text={row.diagnosis} />}
      {row.treatment_plan_detail && <LabeledText label="Treatment Plan" text={row.treatment_plan_detail} />}
      {row.num_sittings ? <Fact label="Number of Sittings" value={String(row.num_sittings)} /> : null}
    </section>
  )
}

const SATISFACTION_BADGE: Record<string, { bg: string; color: string }> = {
  'Excellent':          { bg: '#DCFCE7', color: '#166534' },
  'Good':               { bg: '#DBEAFE', color: '#1D4ED8' },
  'Satisfactory':       { bg: '#FEF3C7', color: '#92400E' },
  'Requires follow-up': { bg: '#FEE2E2', color: '#991B1B' },
}

// Section 5 — dentist conclusion (✅), with a colour-coded satisfaction badge.
function ConclusionCard({ row }: { row: CaseRow }) {
  if (!row.outcome_summary && !row.key_learning && !row.patient_satisfaction) return null
  const badge = row.patient_satisfaction ? SATISFACTION_BADGE[row.patient_satisfaction] : undefined
  const hasText = !!(row.outcome_summary || row.key_learning)
  return (
    <section style={templateCardStyle}>
      <h2 style={templateHeadingStyle}>✅ Dentist Conclusion</h2>
      {row.patient_satisfaction && (
        <div style={{ marginBottom: hasText ? 16 : 0 }}>
          <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 12px', borderRadius: 999, background: badge?.bg ?? '#F1F5F9', color: badge?.color ?? '#475569' }}>
            Patient satisfaction: {row.patient_satisfaction}
          </span>
        </div>
      )}
      {row.outcome_summary && <LabeledText label="Outcome Summary" text={row.outcome_summary} />}
      {row.key_learning && <LabeledText label="Key Learning" text={row.key_learning} />}
    </section>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#94A3B8', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 16, color: '#0F1923', fontWeight: 700 }}>{value}</div>
    </div>
  )
}

// What patients and Google see for an approved case: title, treatment,
// dentist, city and a short description. No photos, X-rays, patient age or
// gender, clinical notes, costs or discussion.
function PublicCaseSummary({ row, slug, photoCount }: { row: CaseRow; slug: string; photoCount: number }) {
  const spec = getSpecialty(row.specialty)
  const d = row.dentists
  const cityName = cityNameOf(d?.city)
  const who = d?.name ? personName(d.name, d) : 'A verified dentist'
  const summary = summaryText(row.description, 300)
  const url = `${NATIONAL_ORIGIN}/cases/${slug}`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: row.title.slice(0, 110),
        ...(summary ? { description: summary } : {}),
        url,
        mainEntityOfPage: url,
        datePublished: row.created_at,
        ...(spec ? { about: { '@type': 'MedicalProcedure', name: spec.label } } : {}),
        author: d ? {
          '@type': 'Person',
          name: who,
          url: `${NATIONAL_ORIGIN}/professional/${d.slug}`,
          ...(d.clinic_name ? { worksFor: { '@type': 'Dentist', name: d.clinic_name, ...(cityName ? { address: { '@type': 'PostalAddress', addressLocality: cityName, addressCountry: 'IN' } } : {}) } } : {}),
        } : undefined,
        publisher: { '@type': 'Organization', name: 'Dentist In India', url: NATIONAL_ORIGIN },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Dentist In India', item: NATIONAL_ORIGIN },
          ...(d ? [{ '@type': 'ListItem', position: 2, name: who, item: `${NATIONAL_ORIGIN}/professional/${d.slug}` }] : []),
          { '@type': 'ListItem', position: d ? 3 : 2, name: row.title.slice(0, 80), item: url },
        ],
      },
    ],
  }
  return (
    <NationalShell badge="Case">
      <RememberRef />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '32px 16px 64px' }}>
        <nav style={{ fontSize: 13, color: '#64748B', marginBottom: 16 }}>
          <Link href="/" style={{ color: '#64748B', textDecoration: 'none' }}>Home</Link>
          {d && <> › <Link href={`/professional/${d.slug}`} style={{ color: '#64748B', textDecoration: 'none' }}>{who}</Link></>}
          {' '}› Case
        </nav>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {spec && <span style={ui.pill(spec.bg, spec.color)}>{spec.label}</span>}
          {cityName && <span style={ui.pill('#F1F5F9', '#334155')}>{cityName}</span>}
        </div>
        <h1 style={{ ...ui.h1, fontSize: 28 }}>{row.title}</h1>
        {d && (
          <p style={{ fontSize: 14, color: '#475569', margin: '0 0 20px' }}>
            Treated and shared by{' '}
            <Link href={`/professional/${d.slug}`} style={{ color: '#1D4ED8', fontWeight: 700, textDecoration: 'none' }}>{who}</Link>
            {d.clinic_name && <> · {d.clinic_name}</>}
            {d.is_verified && <span style={{ marginLeft: 8, ...ui.pill('#DCFCE7', '#166534') }}>✓ Verified</span>}
          </p>
        )}
        {summary && (
          <section style={{ ...ui.card, padding: 20, marginBottom: 16 }}>
            <h2 style={{ ...ui.h2, fontSize: 16 }}>About this case</h2>
            <p style={ui.sub}>{summary}</p>
          </section>
        )}
        <section style={{ ...ui.card, padding: 20, background: '#F8FAFC', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ ...ui.sub, fontSize: 14 }}>
            {photoCount > 0 ? 'Clinical photos, X-rays and' : 'Full clinical details and'} the discussion between dentists are shared only with registered dentists.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {d && <Link href={`/professional/${d.slug}`} style={ui.btn}>See {who}&apos;s profile</Link>}
            <Link href={`/for-dentists/login?next=${encodeURIComponent(`/cases/${slug}`)}`} style={ui.btnGhost}>I&apos;m a dentist, sign in</Link>
          </div>
        </section>
      </main>
    </NationalShell>
  )
}
