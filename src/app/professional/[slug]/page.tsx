import type { Metadata } from 'next'
import Avatar from '@/components/national/home/Avatar'
import { profileBadges } from '@/lib/profileBadges'
import { loadTeacherTags } from '@/lib/batch'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { getDentistPublishedArticles } from '@/lib/publicArticles'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { drName } from '@/lib/dentistName'
import FollowButton from '@/components/national/FollowButton'
import { messagesEnabled, messageRuleFor } from '@/lib/dentistMessages'
import { readPrivacy } from '@/lib/networkPrivacy'
import { loadExpertProfile, expertHeadline, isIndexableNationalProfile } from '@/lib/expertProfile'
import ProfileShareButton from '@/components/national/ProfileShareButton'
import InviteBox from '@/components/national/InviteBox'
import StudentTag from '@/components/national/StudentTag'
import { isStudent, isNoClinic, personName, studentLine, shouldNudgeSwitch } from '@/lib/student'
import OpenToWorkTag from '@/components/national/OpenToWorkTag'
import BlockButton from '@/components/national/BlockButton'
import OpenToWorkCard from '@/components/national/OpenToWorkCard'
import { canSeeOpenToWork, otwViewer } from '@/lib/openToWorkPrivacy'
import ProfileRecs from '@/components/national/recommend/ProfileRecs'
import { profileCredit } from '@/lib/communities'
import ProfileMilestones from '@/components/national/milestones/ProfileMilestones'
import { loadProfileMilestones } from '@/lib/milestones'
import { loadTaggedIn } from '@/lib/tags'
import { jobsEnabled, observedAt } from '@/lib/jobs'
import { getOrCreateInviteCode, loadInviteStats, type InviteStats } from '@/lib/invites'
import {
  adminDb, getViewerDentist, cityNameOf, cityDomainOf, initialsOf, ui,
} from '@/lib/national'

export const dynamic = 'force-dynamic'

// Public expert profile on dentistinindia.in (v1 dentist network).
//
// This is the page a patient lands on when they search a dentist's name,
// before or after a first consultation. It shows expertise and reputation
// only: how many cases the dentist shared with other dentists, how many
// were checked again later, what they do most, badges, articles. No
// X-rays, no clinical discussion (those stay inside the dentists-only case
// library) and no booking: Book goes to the dentist's city site.

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const data = await loadExpertProfile(slug)
  if (!data) return { title: { absolute: 'Profile not found | DentistIn India' }, robots: { index: false, follow: false } }
  const d = data.dentist
  // Dental students: a plain name (not "Dr."), course and college, and kept
  // out of search results so patients looking for a dentist don't land here.
  if (isStudent(d)) {
    const title = `${personName(d.name, d)}, Dental Student${d.college ? ' at ' + d.college : ''} | DentistIn India`
    return {
      title: { absolute: title },
      description: `${personName(d.name, d)}: ${studentLine(d)}. Dental student on DentistIn India.`,
      alternates: { canonical: `${NATIONAL_ORIGIN}/professional/${d.slug}` },
      robots: { index: false, follow: true },
    }
  }
  const city = cityNameOf(d.city)
  const what = expertHeadline(d, data.topSpecialties)
  // Most searches that reach these pages are the clinic's name ("healing
  // faces clinic pune", GSC 23 Dec 2026), so the clinic goes in the title
  // when the dentist shows it publicly (same privacy switch as below).
  const clinic = d.clinic_name && readPrivacy(d.network_privacy).clinic && String(d.clinic_name).trim().toLowerCase() !== String(d.name || '').trim().toLowerCase()
    ? String(d.clinic_name).trim() : null
  const cityBit = city && !(clinic && clinic.toLowerCase().includes(city.toLowerCase())) ? city : null
  const title = clinic
    ? `${drName(d.name)}, ${what} at ${clinic}${cityBit ? ', ' + cityBit : ''} | DentistIn India`
    : `${drName(d.name)}, ${what}${city ? ' in ' + city : ''} | DentistIn India`
  const bits = [
    data.caseCount ? `${data.caseCount} cases shared with dentists across India` : null,
    data.followupCount ? `${data.followupCount} checked after treatment` : null,
    d.is_verified ? 'registration verified' : null,
  ].filter(Boolean).join(', ')
  const description = `${drName(d.name)}${d.clinic_name && readPrivacy(d.network_privacy).clinic ? ', ' + d.clinic_name : ''}${city ? ', ' + city : ''}. ${bits ? bits.charAt(0).toUpperCase() + bits.slice(1) + '.' : ''} ${isNoClinic(d) ? 'See their cases and expertise.' : 'See their expertise and book at the clinic.'}`.trim()
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${NATIONAL_ORIGIN}/professional/${d.slug}` },
    // Still shareable and linked; only kept out of search until it has an
    // About or a case (isIndexableNationalProfile, same rule as the sitemap).
    ...(isIndexableNationalProfile(d, data.caseCount) ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title, description, type: 'profile', siteName: 'DentistIn India',
      url: `${NATIONAL_ORIGIN}/professional/${d.slug}`,
      images: [{ url: `${NATIONAL_ORIGIN}/api/og/profile/${d.slug}`, width: 1200, height: 630, type: 'image/png', alt: drName(d.name) }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [`${NATIONAL_ORIGIN}/api/og/profile/${d.slug}`] },
  }
}

export default async function ExpertProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const data = await loadExpertProfile(slug)
  if (!data) notFound()
  const { dentist: d, caseCount, followupCount, answersCount, helpfulCount: caseHelpful, likeCount, followerCount, topSpecialties, helpedCount, thankNotes } = data
  // Communities (6 Dec 2026): founder/admin roles and helpful answers inside communities.
  const community = await profileCredit(d.id)
  const helpfulCount = caseHelpful + (community?.helpful || 0)
  const student = isStudent(d)
  const noClinic = isNoClinic(d)
  const name = personName(d.name, d)
  const otwRoles: string[] = Array.isArray(d.open_to_work_roles) ? d.open_to_work_roles : []

  const viewer = await getViewerDentist()
  // Open to Work is private (4 Dec 2026, src/lib/openToWorkPrivacy.ts): only
  // signed-in dentists with a clinic see it, never patients or Google.
  const openToWork = !student && canSeeOpenToWork(d, await otwViewer(adminDb(), viewer?.id))
  const isOwner = !!viewer && viewer.id === d.id
  // Milestones strip (6 Dec 2026): dentists-only ones only for signed-in dentists.
  const milestones = await loadProfileMilestones({ id: d.id as string, clinic_name: (d.clinic_name as string | null) ?? null }, !!viewer).catch(() => [])
  // What Others See (4 Dec 2026, src/lib/networkPrivacy.ts). The owner sees
  // the same page, so it works as a preview.
  const pv = readPrivacy(d.network_privacy)
  let isFollowing = false
  let canMessage = false
  let messageNote = ''
  let iBlocked = false
  if (viewer && !isOwner) {
    // Blocking (4 Dec 2026): a dentist who blocked you is gone for you.
    const { data: blocks } = await adminDb().from('dentist_blocks').select('blocker_id')
      .or(`and(blocker_id.eq.${viewer.id},blocked_id.eq.${d.id}),and(blocker_id.eq.${d.id},blocked_id.eq.${viewer.id})`).limit(2)
    if ((blocks || []).some((b: { blocker_id: string }) => b.blocker_id === d.id)) notFound()
    iBlocked = (blocks || []).some((b: { blocker_id: string }) => b.blocker_id === viewer.id)
  }
  if (viewer && !isOwner && !iBlocked) {
    const { data: f } = await adminDb().from('dentist_follows').select('id').eq('follower_id', viewer.id).eq('following_id', d.id).maybeSingle()
    isFollowing = !!f
    if (messagesEnabled()) {
      const rule = await messageRuleFor(adminDb(), d.id, viewer.id)
      canMessage = rule.allowed
      messageNote = rule.note
    }
  }
  const articles = await getDentistPublishedArticles(d.id).catch(() => [])
  // Tag Colleagues (9 Dec 2026): cases and posts colleagues tagged this dentist in.
  const observed = jobsEnabled() ? await observedAt(d.id as string) : []
  // Verified student tick (college ID approved, 12 Dec 2026). Soft before the SQL runs.
  const studentChecked = student ? await adminDb().from('dentists').select('student_verified_at').eq('id', d.id).maybeSingle()
    .then(r => !r.error && !!(r.data as { student_verified_at?: string | null } | null)?.student_verified_at, () => false) : false
  const taggedIn = viewer && !iBlocked ? await loadTaggedIn(adminDb(), d.id, { own: isOwner, limit: 12 }) : []
  const teacherTags = viewer && !iBlocked ? await loadTeacherTags(d.id).catch(() => ({ enabled: false, myTeachers: [], trained: [] })) : { enabled: false, myTeachers: [], trained: [] }

  // Invite a colleague: owner only. Hidden until the invite SQL has run.
  let invite: { code: string; stats: InviteStats } | null = null
  if (isOwner) {
    const code = await getOrCreateInviteCode(d.id).catch(() => null)
    if (code) invite = { code, stats: await loadInviteStats(d.id, code) }
  }

  const cityName = cityNameOf(d.city)
  const domain = cityDomainOf(d.city)
  const skills: string[] = Array.isArray(d.top_skills) ? d.top_skills.slice(0, 3) : []
  const badges = await profileBadges(d, topSpecialties, student, helpfulCount)

  const stats = [
    { n: helpedCount, label: helpedCount === 1 ? 'colleague says this doctor helped them' : 'colleagues say this doctor helped them' },
    { n: caseCount, label: 'cases shared with other dentists' },
    { n: followupCount, label: 'cases checked again after treatment' },
    { n: likeCount, label: 'likes from other dentists on their cases' },
    { n: helpfulCount, label: 'times their advice helped another dentist' },
    { n: followerCount, label: 'dentists follow their work' },
    { n: articles.length, label: 'articles written for patients' },
  ].filter(s => !(student && s.label.startsWith('articles')))

  return (
    <NationalShell>
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px 64px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <section style={{ ...ui.card, padding: '28px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
          <div style={{ width: 96, height: 96, borderRadius: '50%', overflow: 'hidden', background: '#DBEAFE', color: '#1D4ED8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 30 }}>
            {d.profile_photo && pv.photo ? <img src={d.profile_photo} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initialsOf(d.name)}
          </div>
          <h1 style={{ ...ui.h1, margin: 0 }}>{name}{student && <> <StudentTag style={{ fontSize: 13, marginLeft: 4 }} />{studentChecked && <span title="College ID checked by dentistIN" style={{ fontSize: 13, fontWeight: 700, color: '#1877F2', marginLeft: 4 }}>✓ Verified</span>}</>}{openToWork && <> <OpenToWorkTag style={{ fontSize: 13, marginLeft: 4 }} /></>}</h1>
          {student ? (
            <div style={{ fontSize: 15, color: '#475569' }}>
              {studentLine(d)}{d.graduation_year ? <><br /><span style={{ fontSize: 13 }}>Graduating {d.graduation_year}</span></> : null}
            </div>
          ) : (
          <div style={{ fontSize: 15, color: '#475569' }}>
            {expertHeadline(d, topSpecialties)}{cityName ? ` · ${cityName}` : ''}
          </div>
          )}
          {openToWork && (otwRoles.length > 0 || d.open_to_work_place) && (
            <div style={{ fontSize: 14, color: '#166534', fontWeight: 600 }}>
              Looking for {otwRoles.length ? otwRoles.join(', ') : 'work'}{d.open_to_work_place ? ` · ${d.open_to_work_place}` : ''}
            </div>
          )}
          {!student && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {pv.experience && d.qualifications && <span style={ui.pill('#EFF6FF', '#1D4ED8')}>{d.qualifications}</span>}
            {pv.experience && typeof d.experience_years === 'number' && d.experience_years > 0 && <span style={ui.pill('#EFF6FF', '#1D4ED8')}>{d.experience_years}+ years</span>}
            {pv.clinic && d.clinic_name && <span style={ui.pill('#F1F5F9', '#334155')}>{d.clinic_name}</span>}
          </div>}
          {d.patient_line && (
            <p style={{ fontSize: 15, fontStyle: 'italic', color: '#334155', margin: '4px 0 0', maxWidth: 520 }}>&ldquo;{d.patient_line}&rdquo;</p>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
            {domain && !student && (
              <a href={`https://${domain}/dentist/${d.slug}`} style={ui.btn}>Book at the clinic{cityName ? ` in ${cityName}` : ''}</a>
            )}
            {isOwner && <Link href="/claim" style={ui.btnGhost}>Edit My Profile</Link>}
            {isOwner && <Link href="/professional/me/privacy" style={ui.btnGhost}>What Others See</Link>}
            {isOwner && student && <Link href="/professional/me/switch" style={ui.btn}>Switch to Practising</Link>}
            {isOwner && noClinic && <Link href="/professional/me/switch" style={ui.btn}>Add Your Clinic</Link>}
            <ProfileShareButton slug={d.slug} name={d.name} dentistId={d.id} isOwner={isOwner} />
            {viewer && !isOwner && !iBlocked && <FollowButton slug={d.slug} initialFollowing={isFollowing} />}
            {viewer && !isOwner && <BlockButton dentistId={d.id} name={drName(d.name)} initialBlocked={iBlocked} />}
            {viewer && !isOwner && canMessage && <Link href={`/messages/to/${d.slug}`} style={ui.btnGhost}>Message</Link>}
          </div>
          {pv.counts && helpedCount > 0 && (
            <a href="#thanks" style={{ fontSize: 14, fontWeight: 700, color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 999, padding: '6px 14px', textDecoration: 'none' }}>
              🙏 Helped {helpedCount} colleague{helpedCount === 1 ? '' : 's'}
            </a>
          )}
          {iBlocked && <div style={{ fontSize: 12, color: '#475569' }}>You blocked this dentist. You don&apos;t see their cases or posts, and you can&apos;t message each other.</div>}
          {messageNote && !canMessage && <div style={{ fontSize: 12, color: '#475569' }}>{messageNote}</div>}
          {domain && !student && <div style={{ fontSize: 12, color: '#475569' }}>Booking opens on {domain}</div>}
        </section>

        {isOwner && student && shouldNudgeSwitch(d) && (
          <section style={{ ...ui.card, background: '#ECFDF5', borderColor: '#A7F3D0', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: 16, color: '#065F46' }}>Graduated? Switch to Practising</div>
            <div style={{ fontSize: 14, color: '#065F46', lineHeight: 1.5 }}>Add your registration number, and your clinic if you have one. Your followers, cases and comments stay with you, and patients can find your clinic.</div>
            <div><Link href="/professional/me/switch" style={{ ...ui.btn, background: '#047857' }}>Switch to Practising</Link></div>
          </section>
        )}

        {isOwner && !student && (
          <OpenToWorkCard initialOpen={!!d.open_to_work} initialRoles={otwRoles} initialPlace={d.open_to_work_place || ''}
            initialVisibility={d.open_to_work_visibility === 'hidden' ? 'hidden' : 'clinics'} initialHideCurrent={d.open_to_work_hide_current !== false} initialAlerts={d.open_to_work_alerts !== false} />
        )}

        {pv.counts && <section>
          <h2 style={ui.h2}>{student ? 'Activity on DentistIn' : 'Why other dentists trust this doctor'}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
            {stats.map(s => (
              <div key={s.label} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 26, color: '#1D4ED8' }}>{s.n}</div>
                <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.4 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </section>}

        {community && community.roles.length > 0 && (
          <section>
            <h2 style={ui.h2}>Communities</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {community.roles.map(r => (
                <div key={r.slug} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#0F1923' }}>{r.role}, {r.name}</div>
                  <div style={{ fontSize: 13, color: '#475569' }}>A community of {r.members} dentist{r.members === 1 ? '' : 's'} on DentistIn</div>
                </div>
              ))}
            </div>
          </section>
        )}

        <ProfileMilestones items={milestones} isOwner={isOwner} />

        {observed.length > 0 && (
          <section>
            <h2 style={ui.h2}>Observed At</h2>
            <div style={{ ...ui.card, padding: 0 }}>
              {observed.map((o, i) => (
                <Link key={o.id} href={`/observership/${o.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: 14, borderTop: i ? '1px solid #E2E8F0' : 'none', textDecoration: 'none', color: '#0F172A' }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{o.clinicName}</span>
                  <span style={{ fontSize: 13, color: '#475569' }}>{o.specialtyLabel} observership · {o.place} · {o.when}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {badges.length > 0 && (
          <section>
            <h2 style={ui.h2}>Earned on DentistIn</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              {badges.map(b => (
                <div key={b.label} style={{ borderRadius: 12, padding: '12px 14px', background: b.bg, color: b.color }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{b.label}</div>
                  <div style={{ fontSize: 12, marginTop: 2 }}>{b.sub}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Say Thanks (6 Dec 2026): notes are for signed-in dentists only. */}
        {viewer && (thankNotes.length > 0 || isOwner) && (
          <section id="thanks" style={{ scrollMarginTop: 80 }}>
            <h2 style={ui.h2}>Thank-You Notes from Colleagues</h2>
            {thankNotes.length === 0 ? (
              <div style={{ ...ui.card, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
                No notes yet. When your reply helps a colleague, they can tap Say Thanks and their note shows here.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {thankNotes.map(t => (
                  <div key={t.id} style={{ ...ui.card, display: 'flex', gap: 12, alignItems: 'flex-start', background: '#FFFBEB', borderColor: '#FDE68A' }}>
                    <Link href={`/professional/${t.from.slug}`} aria-label={t.from.name} style={{ display: 'inline-flex', flex: 'none' }}><Avatar name={t.from.name} photo={t.from.photo} size={36} /></Link>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, color: '#0F1923', lineHeight: 1.5 }}>&ldquo;{t.note}&rdquo;</div>
                      <div style={{ fontSize: 12.5, color: '#92400E', marginTop: 2 }}>
                        <Link href={`/professional/${t.from.slug}`} style={{ color: '#92400E', fontWeight: 700, textDecoration: 'none' }}>{t.from.name}</Link> · {timeAgo(t.at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Teachers (6 Dec 2026, round 2): "this dentist trained me", both ways. Signed-in dentists only. */}
        {viewer && teacherTags.enabled && (teacherTags.trained.length > 0 || teacherTags.myTeachers.length > 0 || isOwner) && (
          <section id="taught" style={{ scrollMarginTop: 80, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {teacherTags.trained.length > 0 && (
              <>
                <h2 style={{ ...ui.h2, margin: 0 }}>{isOwner ? 'Dentists You Trained' : 'Dentists This Doctor Trained'}</h2>
                <div style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {teacherTags.trained.map(t => (
                    <div key={t.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <Link href={`/professional/${t.student.slug}`} aria-label={t.student.name} style={{ display: 'inline-flex', flex: 'none' }}><Avatar name={t.student.name} photo={t.student.photo} size={36} /></Link>
                      <div style={{ minWidth: 0 }}>
                        <Link href={`/professional/${t.student.slug}`} style={{ fontSize: 15, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{t.student.name}</Link>
                        {t.note && <div style={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>&ldquo;{t.note}&rdquo;</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {teacherTags.myTeachers.length > 0 && (
              <>
                <h2 style={{ ...ui.h2, margin: 0 }}>{isOwner ? 'Teachers Who Trained You' : 'Trained By'}</h2>
                <div style={{ ...ui.card, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {teacherTags.myTeachers.map(t => t.teacher
                    ? <Link key={t.id} href={`/professional/${t.teacher.slug}`} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}><Avatar name={t.teacher.name} photo={t.teacher.photo} size={30} />{t.teacher.name}</Link>
                    : <span key={t.id} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14, fontWeight: 700, color: '#0F1923' }}><Avatar name={t.teacherName || 'Teacher'} photo={null} size={30} />{t.teacherName}</span>)}
                </div>
              </>
            )}
            {isOwner && <Link href="/batch#teachers" style={{ ...ui.btnGhost, alignSelf: 'flex-start' }}>{teacherTags.myTeachers.length ? 'Edit My Teachers' : 'Tag a Teacher Who Trained You'}</Link>}
          </section>
        )}

        {viewer && (taggedIn.length > 0 || isOwner) && (
          <section id="tagged" style={{ scrollMarginTop: 80, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ ...ui.h2, margin: 0 }}>Tagged</h2>
              {isOwner && <Link href="/professional/me/tags" style={{ fontSize: 14, fontWeight: 700, color: '#1877F2', textDecoration: 'none' }}>Tag Settings</Link>}
            </div>
            {taggedIn.length === 0 ? (
              <p style={{ ...ui.sub, margin: 0 }}>When a colleague tags you in a case or post, it shows here.</p>
            ) : (
              <div style={{ ...ui.card, padding: 0 }}>
                {taggedIn.map((t, i) => (
                  <Link key={t.tagId} href={t.href} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: 14, borderTop: i ? '1px solid #E2E8F0' : 'none', textDecoration: 'none', color: '#0F172A' }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{t.title}</span>
                    <span style={{ fontSize: 13, color: '#475569' }}>
                      {t.kind === 'case' ? 'Case' : 'Post'} by {t.by.name}
                      {isOwner && t.pending ? ' · Waiting for your OK' : isOwner && t.hidden ? ' · Hidden from your profile' : ''}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {(topSpecialties.length > 0 || skills.length > 0) && (
          <section>
            <h2 style={ui.h2}>{student ? 'What They Share Most' : 'What this doctor does most'}</h2>
            <div style={{ ...ui.card, padding: 0 }}>
              {topSpecialties.length > 0
                ? topSpecialties.map((s, i) => (
                  <div key={s.slug} style={{ display: 'flex', justifyContent: 'space-between', padding: 14, borderTop: i ? '1px solid #E2E8F0' : 'none', fontSize: 15 }}>
                    <span style={{ fontWeight: 600 }}>{getSpecialty(s.slug)?.label || s.slug}</span>
                    <span style={{ color: '#475569' }}>{s.count} case{s.count === 1 ? '' : 's'}</span>
                  </div>
                ))
                : skills.map((s, i) => (
                  <div key={s} style={{ padding: 14, borderTop: i ? '1px solid #E2E8F0' : 'none', fontSize: 15, fontWeight: 600 }}>{s}</div>
                ))}
            </div>
            <p style={{ fontSize: 12, color: '#475569', marginTop: 8 }}>X-rays and clinical discussion are shared only between dentists.</p>
          </section>
        )}

        {articles.length > 0 && domain && (
          <section>
            <h2 style={ui.h2}>Articles for Patients</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {articles.slice(0, 5).map(a => (
                <a key={a.slug} href={`https://${domain}/dentist/${d.slug}/articles/${a.slug}`} style={{ ...ui.card, fontSize: 15, fontWeight: 600, color: '#0F1923', textDecoration: 'none' }}>{a.title}</a>
              ))}
            </div>
          </section>
        )}

        {/* About (7 Dec 2026): the bio from Edit Professional Profile or the app's Edit My Profile. */}
        {(d.professional_bio || d.bio) && <TextBlock title="About" value={String(d.professional_bio || d.bio)} />}

        {(d.publications || d.hospital_affiliations) && (
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {d.publications && <TextBlock title="Courses, talks and publications" value={d.publications} />}
            {d.hospital_affiliations && <TextBlock title="Hospital Affiliations" value={d.hospital_affiliations} />}
          </section>
        )}

        {viewer && !student && <ProfileRecs dentist={{ id: d.id, name: d.name, slug: d.slug }} viewerId={viewer.id} />}

        {invite && (
          <InviteBox
            dentistId={d.id}
            code={invite.code}
            sent={invite.stats.sent}
            joined={invite.stats.joined}
            recent={invite.stats.recent.map(r => ({ name: drName(r.name), slug: r.slug, when: timeAgo(r.created_at) }))}
          />
        )}

        {viewer && (
          <section style={{ ...ui.card, background: '#0F1923', borderColor: '#0F1923', color: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 700 }}>{viewer.student ? 'You\'re signed in as a student' : 'You\'re signed in as a dentist'}</div>
            {(isOwner || (pv.posts && pv.counts)) && <div style={{ fontSize: 14, color: '#CBD5E1' }}>{answersCount} replies on other dentists&apos; cases.</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(isOwner || pv.cases) && <Link href={`/cases?by=${d.slug}`} style={{ ...ui.btn, background: '#fff', color: '#0F1923' }}>{isOwner ? 'My Cases' : 'Their Cases'}</Link>}
              {isOwner && <Link href="/cases/new" style={ui.btn}>Post a Case</Link>}
            </div>
          </section>
        )}
      </main>
    </NationalShell>
  )
}

function TextBlock({ title, value }: { title: string; value: string }) {
  return (
    <div style={ui.card}>
      <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, margin: '0 0 8px' }}>{title}</h3>
      <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, whiteSpace: 'pre-wrap', margin: 0 }}>{value}</p>
    </div>
  )
}

function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 14) return 'Last week'
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
