import Link from 'next/link'
import NationalShell from '../NationalShell'
import FollowButton from '../FollowButton'
import InviteBox from '../InviteBox'
import Avatar from './Avatar'
import ClinicLink from './ClinicLink'
import HomeColumns from './HomeColumns'
import PostComposer from './PostComposer'
import AskCard from './AskCard'
import ConsultantsCard from './ConsultantsCard'
import Feed from './Feed'
import WeekCard from './WeekCard'
import BriefCard from './BriefCard'
import YearCard from './YearCard'
import { loadDailyBrief } from '@/lib/dailyBrief'
import { reviewYear } from '@/lib/yearReview'
import { loadBoard, parseMonth } from '@/lib/boards'
import { openHelpNearby } from '@/lib/help'
import FirstCaseCard from './FirstCaseCard'
import WaitingCard from '../love2/WaitingCard'
import SeniorsCard from '../love2/SeniorsCard'
import CaseNightCard from '../love2/CaseNightCard'
import { loadWaiting } from '@/lib/waitingForYou'
import { loadSeniorCases } from '@/lib/seniors'
import { loadNextNight, startsWithin } from '@/lib/caseNights'
import TodayMilestoneCard from '../milestones/TodayMilestoneCard'
import CelebratingCard from '../milestones/CelebratingCard'
import { loadHomeMilestones } from '@/lib/milestones'
import AppAlertsCard from '../AppAlertsCard'
import OpenToWorkCard from '../OpenToWorkCard'
import FinishProfileCard from './FinishProfileCard'
import { getOrCreateInviteCode, loadInviteStats } from '@/lib/invites'
import { inviteMessage, loadWeek, weekCardHidden } from '@/lib/weeklyActivity'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getSpecialty } from '@/lib/dentalSpecialties'
import type { DentistHomeData } from '@/lib/dentistHome'
import WeekBestCard from '../contests/WeekBestCard'
import HomeJobsCard from '../jobs/HomeJobsCard'
import { homeJobs, jobsEnabled } from '@/lib/jobs'
import HomeMdsCard from '../mds/HomeMdsCard'
import { loadDaily, mdsEnabled } from '@/lib/mdsDaily'
import { lastWeekWinners } from '@/lib/contests'

// Signed-in dentist home on dentistinindia.in (Ashish's sketch, approved
// 26 Nov 2026): profile on the left, Post wall + community feed in the
// middle, Manage my clinic + suggestions + city-site status on the right.

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }
const h4: React.CSSProperties = { margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923' }
const sub: React.CSSProperties = { margin: 0, fontSize: 12.5, color: '#64748B' }
const ghost: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 38, padding: '0 12px', borderRadius: 8, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 13, textDecoration: 'none' }

function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000)
  if (days < 1) return 'today'
  if (days < 30) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export default async function DentistHome({ data }: { data: DentistHomeData }) {
  const { me, clinic } = data
  const code = await getOrCreateInviteCode(me.id)
  const invite = code ? await loadInviteStats(me.id, code) : null
  // "Post your first case" card (27 Nov 2026) until the dentist has a case
  // live or in review; it takes the place of the "Your week" card.
  const needsFirstCase = me.liveCases === 0
  // "Your week" card (27 Nov 2026): hidden until next Monday once closed.
  const week = needsFirstCase || (await weekCardHidden(me.id)) ? null : await loadWeek(me.id)
  const inviteLink = code ? `${NATIONAL_ORIGIN}/invite/${code}` : null
  // The "my specialty" feed tab follows the specialty they post most in.
  const topSpec = data.feed.find(it => it.type === 'case' && it.author.id === me.id && it.specialty)
  const spec = topSpec && topSpec.type === 'case' && topSpec.specialty ? getSpecialty(topSpec.specialty) : null
  // Daily 2-minute brief and Year in Review (6 Dec 2026).
  const brief = await loadDailyBrief({ id: me.id, specialty: spec?.slug ?? null }).catch(() => null)
  const year = reviewYear()
  // City board (6 Dec 2026): top 3 helpers this month in their city, else All India.
  const board = await loadBoard({ scope: me.citySlug ? 'city' : 'india', city: me.citySlug, month: parseMonth(null), viewerId: me.id, top: 3 }).catch(() => null)
  // Help in a crisis (6 Dec 2026): open requests from colleagues in my city.
  const helpNearby = await openHelpNearby({ id: me.id, city: me.citySlug }).catch(() => 0)
  // Round 2 (6 Dec 2026): what is waiting for this dentist, the weekly Case
  // Night (shown from 7 days before) and newest cases from invited seniors.
  const [waiting, nightRes, seniorCases] = await Promise.all([
    loadWaiting({ id: me.id, city: me.citySlug, specialty: spec?.slug ?? null, skipCaseId: brief?.question?.kind === 'case' ? brief.question.id : null }).catch(() => []),
    loadNextNight(me.id).catch(() => ({ enabled: false, night: null })),
    loadSeniorCases({ limit: 3, excludeId: me.id }).catch(() => []),
  ])
  const night = nightRes.night && startsWithin(nightRes.night, 7) ? nightRes.night : null
  const first = me.name.replace(/^dr\.?\s+/i, '').split(/\s+/)[0] || ''
  const firstName = !first ? 'Doctor' : me.student ? first : `Dr. ${first}`
  // Milestones (6 Dec 2026): my special day, and colleagues celebrating.
  const milestones = await loadHomeMilestones({ id: me.id, city: me.citySlug }).catch(() => null)
  const myMilestone = milestones?.mine.cards[0] ?? null
  // Weekly challenge (9 Dec 2026): last week's winners, 7 days on Home.
  const weekBest = await lastWeekWinners().catch(() => [])
  // Jobs card (Ashish, 10 Dec 2026): newest open jobs near the dentist.
  const jobs = await homeJobs(me.id, me.citySlug).catch(() => null)
  // Daily MDS Question (12 Dec 2026): students, interns, No Clinic Yet; practising dentists opt in.
  const mds = mdsEnabled() ? await loadDaily(me.id).catch(() => null) : null

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <nav className="dh-hnav" aria-label="Main" style={{ display: 'flex', gap: 2 }}>
        {[{ href: '/ask', l: 'Ask' }, { href: '/cases', l: 'Cases' }, ...(jobsEnabled() ? [{ href: '/jobs', l: 'Jobs' }] : []), { href: '/events', l: 'Events' }, { href: '/experts', l: 'Find an Expert' }].map(n => (
          <Link key={n.href} href={n.href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 10px', fontSize: 14, fontWeight: 600, color: '#334155', textDecoration: 'none' }}>{n.l}</Link>
        ))}
      </nav>
      <ClinicLink page="home" label="Manage My Clinic" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40, padding: '0 12px', borderRadius: 10, background: '#EAF6FF', color: '#1877F2', border: '1px solid #B9DDF6', fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 21V9l9-6 9 6v12" /><path d="M10 21v-5h4v5M12 8v4M10 10h4" /></svg>
        My Clinic
      </ClinicLink>
      <Link href={`/professional/${me.slug}`} aria-label="My public profile" style={{ display: 'inline-flex' }}>
        <Avatar name={me.name} photo={me.photo} size={38} />
      </Link>
    </div>
  )

  const stats = [
    { n: me.cases, l: 'Cases' },
    { n: me.followers, l: 'Followers' },
    { n: me.following, l: 'Following' },
    { n: me.helpful, l: 'Helpful' },
  ]

  const strip = (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 14, background: '#fff', borderBottom: '1px solid #E2E8F0' }}>
      <Avatar name={me.name} photo={me.photo} size={54} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F1923' }}>{me.name}</div>
        <div style={{ fontSize: 12.5, color: '#64748B' }}>{me.headline}{me.cityName ? ` · ${me.cityName}` : ''}</div>
        <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#334155', marginTop: 4, flexWrap: 'wrap' }}>
          <span><strong>{me.cases}</strong> cases</span><span><strong>{me.followers}</strong> followers</span><span><strong>{me.helpful}</strong> helpful</span>
        </div>
      </div>
      <Link href={`/professional/${me.slug}`} style={ghost}>Profile</Link>
    </div>
  )

  const left = (
    <>
      <div style={{ ...card, alignItems: 'center', textAlign: 'center', padding: 20, gap: 14 }}>
        <span style={{ borderRadius: '50%', boxShadow: '0 0 0 4px #fff, 0 0 0 6px #DBEAFE', display: 'inline-flex' }}><Avatar name={me.name} photo={me.photo} size={96} /></span>
        <div>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 18, color: '#0F1923' }}>{me.name}</h1>
          <div style={{ fontSize: 13.5, color: '#64748B', marginTop: 2 }}>{[me.qualifications, me.cityName].filter(Boolean).join(' · ') || me.headline}</div>
        </div>
        {(me.founding || me.verified) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            {me.founding && <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: '#FEF3C7', color: '#78350F' }}>Founding Dentist</span>}
            {me.verified && <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: '#DCFCE7', color: '#166534' }}>Registration Verified</span>}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', width: '100%', borderTop: '1px solid #E2E8F0', borderBottom: '1px solid #E2E8F0', padding: '12px 0' }}>
          {stats.map(s => (
            <div key={s.l}>
              <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 17, color: '#0F1923', fontVariantNumeric: 'tabular-nums' }}>{s.n}</div>
              <div style={{ fontSize: 11.5, color: '#64748B' }}>{s.l}</div>
            </div>
          ))}
        </div>
        {me.helped > 0 && (
          <Link href={`/professional/${me.slug}#thanks`} style={{ fontSize: 13, fontWeight: 700, color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 999, padding: '5px 12px', textDecoration: 'none' }}>
            🙏 You Helped {me.helped} Colleague{me.helped === 1 ? '' : 's'}
          </Link>
        )}
        {me.skills.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            {me.skills.map(s => <span key={s} style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: '#EFF6FF', color: '#1E3A8A' }}>{s}</span>)}
          </div>
        ) : (
          <Link href="/claim" style={{ fontSize: 13, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>Pick Your Top 3 Skills →</Link>
        )}
        {me.setup < 100 && !me.student && !me.noClinic && (
          <div style={{ width: '100%', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ height: 8, borderRadius: 99, background: '#E2E8F0', overflow: 'hidden' }}>
              <div style={{ width: `${me.setup}%`, height: '100%', background: '#1D4ED8', borderRadius: 99 }} />
            </div>
            <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Profile {me.setup}% done. Finish it from your clinic dashboard.</p>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: '100%' }}>
          {me.student || me.noClinic
            ? <Link href="/claim" style={ghost}>Edit Profile</Link>
            : <ClinicLink page="profile" style={{ ...ghost, width: '100%' }}>Edit Profile</ClinicLink>}
          <Link href={`/professional/${me.slug}`} style={ghost}>Public Page</Link>
        </div>
        <Link href="/account" style={{ fontSize: 13, fontWeight: 600, color: '#64748B', textDecoration: 'none' }}>Account Settings</Link>
      </div>
      {invite && code && (
        <InviteBox dentistId={me.id} code={code} sent={invite.sent} joined={invite.joined}
          recent={invite.recent.slice(0, 3).map(r => ({ name: r.name, slug: r.slug, when: timeAgo(r.created_at) }))} />
      )}
    </>
  )

  const mid = (
    <>
      <AppAlertsCard />
      {data.sentBack.map(c => (
        <Link key={c.id} href={c.href} style={{ display: 'block', background: '#FEE2E2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 14, padding: '14px 16px', textDecoration: 'none', fontSize: 13, lineHeight: 1.5 }}>
          <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>New Photos Needed</span>
          Your case &ldquo;{c.title}&rdquo; is hidden for now.{c.reason ? ` ${c.reason}` : ''}
          <span style={{ display: 'inline-block', marginTop: 8, padding: '8px 14px', background: '#fff', borderRadius: 10, fontWeight: 700 }}>Replace Photos</span>
        </Link>
      ))}
      {mds?.sees && <HomeMdsCard v={mds} />}
      {jobs && <HomeJobsCard jobs={jobs} kind={me.student ? 'student' : me.noClinic ? 'no_clinic' : 'clinic'} />}
      <WaitingCard items={waiting} firstName={firstName} />
      <WeekBestCard winners={weekBest} viewerId={me.id} />
      {night && <CaseNightCard night={night} />}
      {helpNearby > 0 && (
        <Link href="/help" style={{ display: 'block', background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 14, padding: '14px 16px', textDecoration: 'none', fontSize: 13.5, lineHeight: 1.5 }}>
          <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>🆘 {helpNearby === 1 ? 'A Colleague Needs' : `${helpNearby} Colleagues Need`} Help Nearby</span>
          Equipment to lend or a day to cover in {me.cityName || 'your city'}. One reply can save their day.
          <span style={{ display: 'inline-block', marginTop: 8, padding: '8px 14px', background: '#fff', borderRadius: 10, fontWeight: 700 }}>See How You Can Help</span>
        </Link>
      )}
      {myMilestone && (
        <TodayMilestoneCard dentistId={me.id} firstName={firstName}
          card={{ ...myMilestone.due, sharedId: myMilestone.sharedId, congrats: myMilestone.congrats }} />
      )}
      {milestones && <CelebratingCard items={milestones.celebrating} />}
      {me.graduated && !myMilestone && (
        <Link href="/milestones?first=internship#first" style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1px dashed #B9CDE3', borderRadius: 14, padding: '14px 16px', textDecoration: 'none', color: '#0F1923' }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.45, color: '#475569' }}><strong style={{ color: '#0F1923' }}>Finished internship?</strong> Tell your colleagues you are a dentist now. Your teachers and seniors can congratulate you.</span>
          <span style={{ fontSize: 13, fontWeight: 800, padding: '10px 12px', borderRadius: 10, background: '#EEF4FB', color: '#1877F2', whiteSpace: 'nowrap' }}>Add Milestone</span>
        </Link>
      )}
      {brief && <BriefCard brief={brief} dentistId={me.id} />}
      <SeniorsCard cases={seniorCases} />
      {year.showCard && <YearCard year={year.year} slug={me.slug} />}
      {needsFirstCase && <FirstCaseCard cityName={me.cityName} />}
      {week && (
        <WeekCard week={week} dentistId={me.id} inviteLink={inviteLink}
          inviteMessage={inviteLink ? inviteMessage(week, inviteLink) : ''} joined={invite?.joined ?? 0} />
      )}
      <AskCard />
      {process.env.CONSULTANTS_ENABLED === 'true' && <ConsultantsCard />}
      <PostComposer me={{ name: me.name, photo: me.photo }} enabled={data.postsEnabled} />
      <Feed items={data.feed} meId={me.id} followingIds={data.followingIds}
        specialty={spec ? { slug: spec.slug, label: spec.label } : null} event={data.event} cityName={me.cityName} />
    </>
  )

  const stat = (n: number, l: string) => (
    <div style={{ background: 'rgba(255,255,255,0.12)', borderRadius: 10, padding: '8px 10px', minWidth: 0 }}>
      <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{n}</div>
      <div style={{ fontSize: 11.5, color: '#D9EDFB', lineHeight: 1.3 }}>{l}</div>
    </div>
  )
  const quick: React.CSSProperties = { display: 'flex', alignItems: 'center', minHeight: 40, padding: '0 10px', borderRadius: 8, background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: 13, fontWeight: 600, border: 'none', width: '100%', textAlign: 'left' }
  const statusPill = (text: string, kind: 'ok' | 'todo' | 'num') => (
    <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 999, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
      ...(kind === 'ok' ? { background: '#DCFCE7', color: '#166534' } : kind === 'todo' ? { background: '#FEF3C7', color: '#78350F' } : { background: '#F8FAFC', color: '#0F1923', border: '1px solid #E2E8F0' }) }}>{text}</span>
  )
  const row = (label: string, right: React.ReactNode, first = false) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: first ? 'none' : '1px solid #E2E8F0', fontSize: 13.5, color: '#0F1923' }}>
      <span>{label}</span>{right}
    </div>
  )

  const right = (
    <>
      {me.student ? (
      <>
      <FinishProfileCard pct={me.profile.pct} kindLabel={me.profile.kindLabel} items={me.profile.items} note="No clinic, registration number or fee asked." />
      <section style={{ ...card, background: 'linear-gradient(160deg, #1877F2 0%, #084A7C 100%)', border: 'none', color: '#fff' }}>
        <div>
          <h2 style={{ ...h4, color: '#fff', fontSize: 16 }}>{me.graduated ? 'Graduated? Switch to Practising' : 'Student Profile'}</h2>
          <p style={{ ...sub, color: '#D9EDFB' }}>
            {me.graduated
              ? 'Add your registration number, and your clinic if you have one. Your followers, cases and comments stay with you.'
              : 'Your profile is on DentistIn India only, not on patient sites. When you graduate, switch to practising in one step.'}
          </p>
        </div>
        <Link href="/professional/me/switch" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 46, borderRadius: 10, background: '#fff', color: '#1877F2', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>
          Switch to Practising
        </Link>
      </section>
      </>
      ) : me.noClinic ? (
      <>
      <FinishProfileCard pct={me.profile.pct} kindLabel={me.profile.kindLabel} items={me.profile.items} note="Clinic, address and map are not counted." />
      <section style={{ ...card, background: 'linear-gradient(160deg, #1877F2 0%, #084A7C 100%)', border: 'none', color: '#fff' }}>
        <div>
          <h2 style={{ ...h4, color: '#fff', fontSize: 16 }}>No Clinic Yet</h2>
          <p style={{ ...sub, color: '#D9EDFB' }}>
            {me.consultantCity
              ? `Patients on ${me.consultantCity.domain} see you as a Consultant Dentist with no own clinic and can send you an enquiry. Add your clinic and patients can book you.`
              : 'Your profile is on DentistIn India. When you start practising, add your clinic and patients can book you.'}
          </p>
        </div>
        <Link href="/professional/me/switch" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 46, borderRadius: 10, background: '#fff', color: '#1877F2', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>
          Add Your Clinic
        </Link>
      </section>
      <OpenToWorkCard initialOpen={me.openToWork.open} initialRoles={me.openToWork.roles} initialPlace={me.openToWork.place}
        initialVisibility={me.openToWork.visibility} initialHideCurrent={me.openToWork.hideCurrent} initialAlerts={me.openToWork.alerts} />
      </>
      ) : (
      <section style={{ ...card, background: 'linear-gradient(160deg, #1877F2 0%, #084A7C 100%)', border: 'none', color: '#fff' }}>
        <div>
          <h2 style={{ ...h4, color: '#fff', fontSize: 16 }}>Manage My Clinic</h2>
          <p style={{ ...sub, color: '#D9EDFB' }}>{clinic.domain ? `Your dashboard on ${clinic.domain}` : 'Your Clinic Dashboard'}</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
          {stat(clinic.today, 'Appointments Today')}
          {stat(clinic.requests, 'Booking Requests')}
          {stat(clinic.unpaid, 'Unpaid Bills')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <ClinicLink page="appointments" style={quick}>Appointments</ClinicLink>
          <ClinicLink page="patients" style={quick}>Patients</ClinicLink>
          <ClinicLink page="billing" style={quick}>Billing</ClinicLink>
          <ClinicLink page="calendar" style={quick}>Calendar</ClinicLink>
        </div>
        <ClinicLink page="home" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 10, background: '#fff', color: '#1877F2', fontWeight: 800, fontSize: 15, border: 'none', width: '100%' }}>
          Clinic Dashboard
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
        </ClinicLink>
        <div style={{ fontSize: 12, color: '#D9EDFB', textAlign: 'center' }}>Opens already signed in. No second login.</div>
      </section>
      )}

      <section style={{ ...card, borderTop: '3px solid #1877F2' }}>
        <div>
          <h2 style={h4}>Community Suggestions</h2>
          <p style={sub}>{me.cityName ? `Dentists in ${me.cityName} you may know` : 'Dentists you may know'}</p>
        </div>
        {data.suggestions.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>You follow everyone we would suggest right now.</p>
        ) : data.suggestions.map(s => (
          <div key={s.slug} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link href={`/professional/${s.slug}`} style={{ display: 'inline-flex' }} aria-label={s.name}><Avatar name={s.name} photo={s.photo} size={38} /></Link>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Link href={`/professional/${s.slug}`} style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{s.name}</Link>
              <span style={{ display: 'block', fontSize: 12, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.line}</span>
            </div>
            <FollowButton slug={s.slug} initialFollowing={false} compact />
          </div>
        ))}
        <Link href="/experts" style={{ fontSize: 13.5, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>Find More Dentists →</Link>
      </section>

      {board && (
        <section style={{ ...card, borderTop: '3px solid #F59E0B' }}>
          <div>
            <h2 style={h4}>Top Helpers{board.scope === 'city' ? ` in ${board.place}` : ''}</h2>
            <p style={sub}>{board.monthLabel} · colleagues helped</p>
          </div>
          {board.rows.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.5 }}>Nobody yet this month. Answer a colleague and you could be first.</p>
          ) : board.rows.map(r => (
            <Link key={r.id} href={`/professional/${r.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: '#0F1923' }}>
              <span style={{ width: 22, fontSize: 17, textAlign: 'center' }}>{r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank}</span>
              <Avatar name={r.name} photo={r.photo} size={34} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.id === me.id ? 'You' : r.name}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#92400E' }}>🙏 {r.helped}</span>
            </Link>
          ))}
          <Link href="/boards" style={{ fontSize: 13.5, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>See the Full Board →</Link>
        </section>
      )}

      <section style={{ ...card, borderTop: '3px solid #16A34A', gap: 2 }}>
        <h2 style={h4}>Colleagues Have Your Back</h2>
        {[
          { href: '/batch', icon: '🎓', title: 'My Batch', line: 'Find your batchmates and tag the teacher who trained you' },
          { href: '/mentors', icon: '🧭', title: 'A Senior to Ask', line: 'Find a mentor, or become one' },
          { href: '/case-night', icon: '🌙', title: 'Case Night', line: 'One case, one senior, every Thursday 9 PM' },
          { href: '/corner', icon: '🤝', title: 'Difficult Patient Corner', line: 'Private, dentists only, anonymous if you like' },
          { href: '/help', icon: '🆘', title: 'Help in a Crisis', line: 'Borrow equipment or get a day covered' },
        ].map(x => (
          <Link key={x.href} href={x.href} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderTop: '1px solid #F1F5F9', textDecoration: 'none', color: '#0F1923' }}>
            <span aria-hidden="true" style={{ fontSize: 20, width: 26, textAlign: 'center' }}>{x.icon}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>{x.title}</span>
              <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{x.line}</span>
            </span>
            <span aria-hidden="true" style={{ color: '#94A3B8' }}>›</span>
          </Link>
        ))}
        <Link href="/together" style={{ fontSize: 13.5, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none', paddingTop: 8, borderTop: '1px solid #F1F5F9' }}>All Together Features →</Link>
      </section>

      {!me.student && !me.noClinic && <section style={{ ...card, borderTop: '3px solid #1877F2', gap: 4 }}>
        <h2 style={h4}>Your Clinic Website</h2>
        <p style={{ ...sub, marginBottom: 6 }}>{clinic.domain ? `Your page on ${clinic.domain}, where patients book` : 'Your Page Where Patients Book'}</p>
        {row('Profile Page', statusPill(clinic.live ? 'Live' : 'Hidden', clinic.live ? 'ok' : 'todo'), true)}
        {row('Book Button on Google', clinic.googleButton
          ? statusPill('Added', 'ok')
          : <ClinicLink page="google" style={{ border: 'none', background: 'none', padding: 0 }}>{statusPill('Add Now', 'todo')}</ClinicLink>)}
        {row('Patient Reviews', <ClinicLink page="reviews" style={{ border: 'none', background: 'none', padding: 0 }}>{statusPill(String(clinic.reviews), 'num')}</ClinicLink>)}
        {row('Profile views this month', statusPill(String(clinic.profileViews), 'num'))}
        {row('Profile Complete', me.setup >= 100 ? statusPill('100%', 'ok') : <ClinicLink page="profile" style={{ border: 'none', background: 'none', padding: 0 }}>{statusPill(`${me.setup}%`, 'todo')}</ClinicLink>)}
      </section>}
    </>
  )

  return (
    <NationalShell hideNav right={header}>
      <HomeColumns strip={strip} left={left} mid={mid} right={right} />
    </NationalShell>
  )
}
