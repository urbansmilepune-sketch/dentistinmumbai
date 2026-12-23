import Link from 'next/link'
import { LIVE_CITY_CONFIGS, OPENING_CITY_CONFIGS } from '@/config/cities'
import NationalShell from '../NationalShell'
import { jobsEnabled } from '@/lib/jobs'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { adminDb } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { getCityDentistCounts } from '@/lib/cityDentistCounts'
import { personName } from '@/lib/student'
import { cleanName } from '@/lib/dentistName'
import { cityNameOf } from '@/lib/national'
import PatientCityPicker, { type PickerCity } from './PatientCityPicker'

// dentistinindia.in home for signed-out visitors.
//
// 16 Dec 2026 (Ashish, first-visit review): proof first, login second.
// Headline "Showcase Your Best Work to Dentists Across India" with Join Free
// as the big button and three recent real cases beside it; login is a small
// link in the header. Patients get one strip at the top, "Looking for a
// dentist? Pick your city", which opens a city picker of cities that have
// dentists (PatientCityPicker). Replaced the India map + login box (Nov 2026)
// and the "India's first" claim, which we can't prove.
//
// Public cases show title, treatment, reply count and the posting dentist
// only: no photos, X-rays or patient details, the same rule as the public
// /cases list.
//
// 16 Dec 2026 tidy-up (Ashish: "its look so messy"): the top strip and the
// wall of ~60 city chips became one "Looking for a Dentist?" box with the
// city search and the four busiest cities; the full city list (crawlable
// links to every city site) lives on /cities, linked as All Cities in the
// footer. Case cards show the dentist's name and city in place of an empty
// photo icon, and the four feature columns became cards.

const INK = '#0F172A'
const BLUE = '#1877F2'
const LINK = '#0F5FCC'

// Small stroke icons for the feature cards.
const FEATURE_ICONS: Record<string, React.ReactNode> = {
  case: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  name: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
  event: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 10h18M8 2v4M16 2v4" /></>,
  job: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>,
}

async function loadRecentCases(): Promise<Array<{ id: string; title: string; label: string; replies: number; href: string; who: string; initials: string }>> {
  const db = adminDb()
  const { data, error } = await db
    .from('cases')
    .select('id, title, specialty, created_at, dentists!dentist_id(name, city, account_type)')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error || !data?.length) return []
  const rows = data as unknown as Array<{ id: string; title: string | null; specialty: string | null; dentists: { name: string | null; city: string | null; account_type: string | null } | null }>
  const ids = rows.map(r => r.id)
  const { data: comments } = await db.from('case_comments').select('case_id').in('case_id', ids)
  const replies: Record<string, number> = {}
  for (const c of (comments ?? []) as Array<{ case_id: string }>) replies[c.case_id] = (replies[c.case_id] ?? 0) + 1
  // Cases with a discussion first, newest first among equals.
  return rows
    .map((r, i) => ({ r, i, n: replies[r.id] ?? 0 }))
    .sort((a, b) => (b.n - a.n) || (a.i - b.i))
    .slice(0, 3)
    .map(({ r, n }) => {
      const d = r.dentists
      const plain = cleanName(d?.name)
      const initials = plain.split(' ').filter(Boolean).map(w => w[0]).filter(ch => /[A-Za-z]/.test(ch))
      const city = cityNameOf(d?.city)
      return {
      id: r.id,
      title: tidyTitle(r.title).slice(0, 110),
      who: [d?.name ? personName(d.name, d) : null, city].filter(Boolean).join(' · '),
      initials: ((initials[0] ?? '') + (initials.length > 1 ? initials[initials.length - 1] : '')).toUpperCase() || 'Dr',
      label: getSpecialty(r.specialty)?.label ?? 'General Dentistry',
      replies: n,
      href: casePath({ id: r.id, title: r.title, city: r.dentists?.city }),
      }
    })
}

// A title typed all in capitals ("IMPLANT") reads as shouting on the home
// page: show it in sentence case. Mixed-case titles stay as typed.
function tidyTitle(raw: string | null): string {
  const t = String(raw || 'Case').trim().replace(/\s+/g, ' ')
  const letters = t.replace(/[^A-Za-z]/g, '')
  if (letters.length > 3 && letters === letters.toUpperCase()) {
    const lower = t.toLowerCase()
    return lower.charAt(0).toUpperCase() + lower.slice(1)
  }
  return t
}

export default async function NationalLanding() {
  const allCities = [...LIVE_CITY_CONFIGS, ...OPENING_CITY_CONFIGS]
  const [cases, counts] = await Promise.all([loadRecentCases(), getCityDentistCounts()])
  const pickerCities: PickerCity[] = allCities.map(c => ({
    slug: c.citySlug, name: c.cityName, domain: c.domain, count: counts[c.citySlug] ?? 0, lat: c.lat, lng: c.lng,
  }))

  const headerLinks = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <Link href="/for-dentists/login" style={{ fontSize: 15, fontWeight: 700, color: LINK, textDecoration: 'none', padding: '10px 4px' }}>Log In</Link>
      <Link href="/join" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 42, padding: '0 18px', borderRadius: 10, background: BLUE, color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>Join Free</Link>
    </div>
  )

  return (
    <NationalShell hideNav right={headerLinks}>
      <style>{`
        .nh-top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:start;max-width:1200px;margin:0 auto;padding:56px 24px 48px}
        .nh-hero{display:flex;flex-direction:column;gap:18px;padding-top:8px}
        .nh-hero h1{font-size:50px}
        .nh-feats{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}
        @media (max-width:860px){
          .nh-top{grid-template-columns:1fr;gap:28px;padding:24px 16px 28px}
          .nh-hero{gap:12px}
          .nh-hero h1{font-size:30px}
          .nh-feats{grid-template-columns:1fr;gap:12px}
        }
      `}</style>

      <section className="nh-top">
        <div className="nh-hero">
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.02em', margin: 0, color: INK, textWrap: 'balance' }}>
            Showcase Your Best Work to Dentists Across India
          </h1>
          <p style={{ margin: 0, fontSize: 18, color: '#334155', lineHeight: 1.55 }}>
            India&apos;s free network for dentists. Discuss clinical cases, find CDE events and dentist jobs, and become a name patients trust.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
            <Link href="/join" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 54, padding: '0 32px', borderRadius: 12, background: BLUE, color: '#fff', fontSize: 19, fontWeight: 700, textDecoration: 'none', flex: '1 1 160px', maxWidth: 240 }}>Join Free</Link>
            <Link href="/cases" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 54, padding: '0 24px', borderRadius: 12, border: '1.5px solid #CBD5E1', color: INK, fontSize: 17, fontWeight: 700, textDecoration: 'none', flex: '1 1 140px', maxWidth: 200 }}>Browse Cases</Link>
          </div>
          <p style={{ margin: 0, fontSize: 15, color: '#475569' }}>
            Already on a city site? Your profile is waiting. <Link href="/claim" style={{ color: LINK, fontWeight: 700 }}>Claim it</Link>
          </p>
        </div>

        {cases.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#475569' }}>Cases Dentists Are Discussing</h2>
            {cases.map(c => {
              return (
                <Link key={c.id} href={c.href} style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '15px 18px', border: '1.5px solid #E2E8F0', borderRadius: 16, textDecoration: 'none', color: INK, background: '#fff' }}>
                  {c.who && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#475569', minWidth: 0 }}>
                      <span aria-hidden="true" style={{ flex: 'none', width: 32, height: 32, borderRadius: '50%', background: '#D9EDFB', color: LINK, fontWeight: 800, fontSize: 13, display: 'grid', placeItems: 'center' }}>{c.initials}</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.who}</span>
                    </span>
                  )}
                  <span style={{ display: 'block', fontSize: 16.5, fontWeight: 700, lineHeight: 1.35 }}>{c.title}</span>
                  <span style={{ display: 'block', fontSize: 14, color: '#475569' }}>{c.label}{c.replies > 0 ? ` · ${c.replies} repl${c.replies === 1 ? 'y' : 'ies'}` : ''}</span>
                </Link>
              )
            })}
            <Link href="/cases" style={{ fontSize: 15.5, fontWeight: 700, color: LINK, textDecoration: 'none', padding: '4px 0' }}>See all cases ›</Link>
          </div>
        )}
      </section>

      <section style={{ borderTop: '1px solid #E2E8F0', background: '#fff', padding: '48px 16px 8px' }}>
        <div style={{ maxWidth: 1152, margin: '0 auto' }}>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 26, fontWeight: 800, margin: '0 0 20px', color: INK }}>What You Can Do on dentistIN</h2>
          <div className="nh-feats">
            {[
              { k: 'case', t: 'Post a Case', b: 'Share X-rays and one question. Dentists across India reply.', href: '/cases', cta: 'Browse Cases' },
              { k: 'name', t: 'Build Your Name', b: 'Your cases become a public profile patients find.', href: '/experts', cta: 'Expert Profiles' },
              { k: 'event', t: 'Events and Courses', b: 'Seminars, study clubs and hands-on courses in one calendar.', href: '/events', cta: 'Events' },
              ...(jobsEnabled() ? [{ k: 'job', t: 'Dentist Jobs', b: 'Associate, consultant and locum jobs. Free to post and apply.', href: '/jobs', cta: 'See Jobs' }] : []),
            ].map(x => (
              <div key={x.t} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 22, border: '1.5px solid #E2E8F0', borderRadius: 16, background: '#fff' }}>
                <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 10, background: '#D9EDFB', color: BLUE, display: 'grid', placeItems: 'center' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{FEATURE_ICONS[x.k]}</svg>
                </span>
                <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: INK }}>{x.t}</h3>
                <p style={{ margin: 0, fontSize: 15, color: '#475569', lineHeight: 1.5, flex: 1 }}>{x.b}</p>
                <Link href={x.href} style={{ fontSize: 15, fontWeight: 700, color: LINK, textDecoration: 'none' }}>{x.cta} →</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ background: '#fff', padding: '32px 16px 48px' }}>
        <div style={{ maxWidth: 1152, margin: '0 auto' }}>
          <PatientCityPicker cities={pickerCities} />
        </div>
      </section>
    </NationalShell>
  )
}
