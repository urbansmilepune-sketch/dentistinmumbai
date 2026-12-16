import Link from 'next/link'
import { LIVE_CITY_CONFIGS, OPENING_CITY_CONFIGS } from '@/config/cities'
import NationalShell from '../NationalShell'
import { jobsEnabled } from '@/lib/jobs'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { adminDb } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { getCityDentistCounts } from '@/lib/cityDentistCounts'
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
// Public cases show title, treatment and reply count only: no photos,
// X-rays or patient details, the same rule as the public /cases list.
// The strip under the fold stays public on purpose: it gives Google real
// text and crawlable links to every city site.

const INK = '#0F172A'
const BLUE = '#1877F2'
const LINK = '#0F5FCC'

async function loadRecentCases(): Promise<Array<{ id: string; title: string; label: string; replies: number; href: string }>> {
  const db = adminDb()
  const { data, error } = await db
    .from('cases')
    .select('id, title, specialty, created_at, dentists!dentist_id(city)')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error || !data?.length) return []
  const rows = data as unknown as Array<{ id: string; title: string | null; specialty: string | null; dentists: { city: string | null } | null }>
  const ids = rows.map(r => r.id)
  const { data: comments } = await db.from('case_comments').select('case_id').in('case_id', ids)
  const replies: Record<string, number> = {}
  for (const c of (comments ?? []) as Array<{ case_id: string }>) replies[c.case_id] = (replies[c.case_id] ?? 0) + 1
  // Cases with a discussion first, newest first among equals.
  return rows
    .map((r, i) => ({ r, i, n: replies[r.id] ?? 0 }))
    .sort((a, b) => (b.n - a.n) || (a.i - b.i))
    .slice(0, 3)
    .map(({ r, n }) => ({
      id: r.id,
      title: String(r.title || 'Case').slice(0, 110),
      label: getSpecialty(r.specialty)?.label ?? 'General Dentistry',
      replies: n,
      href: casePath({ id: r.id, title: r.title, city: r.dentists?.city }),
    }))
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
    <>
    <PatientCityPicker cities={pickerCities} />
    <NationalShell hideNav right={headerLinks}>
      <style>{`
        .nh-top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:start;max-width:1200px;margin:0 auto;padding:56px 24px 48px}
        .nh-hero{display:flex;flex-direction:column;gap:18px;padding-top:8px}
        .nh-hero h1{font-size:50px}
        .nh-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px}
        @media (max-width:860px){
          .nh-top{grid-template-columns:1fr;gap:28px;padding:24px 16px 28px}
          .nh-hero{gap:12px}
          .nh-hero h1{font-size:30px}
          .nh-strip{grid-template-columns:1fr;gap:16px}
        }
      `}</style>

      <section className="nh-top">
        <div className="nh-hero">
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.02em', margin: 0, color: INK, textWrap: 'balance' }}>
            Showcase Your Best Work to Dentists Across India
          </h1>
          <p style={{ margin: 0, fontSize: 18, color: '#334155', lineHeight: 1.55 }}>
            Build your case portfolio. Connect with the dental community. Become a name patients trust.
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
            <h2 style={{ margin: 0, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#475569' }}>Recent Cases</h2>
            {cases.map(c => {
              return (
                <Link key={c.id} href={c.href} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: 14, border: '1.5px solid #E2E8F0', borderRadius: 16, textDecoration: 'none', color: INK, background: '#fff' }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 56, height: 56, borderRadius: 12, background: '#E7F0FE', display: 'grid', placeItems: 'center' }}>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={LINK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path d="m21 15-5-5L5 19" /></svg>
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 16.5, fontWeight: 700, lineHeight: 1.3 }}>{c.title}</span>
                    <span style={{ display: 'block', fontSize: 14, color: '#475569', marginTop: 3 }}>{c.label}{c.replies > 0 ? ` · ${c.replies} repl${c.replies === 1 ? 'y' : 'ies'}` : ''}</span>
                  </span>
                </Link>
              )
            })}
            <Link href="/cases" style={{ fontSize: 15.5, fontWeight: 700, color: LINK, textDecoration: 'none', padding: '4px 0' }}>See all cases ›</Link>
          </div>
        )}
      </section>

      <section style={{ borderTop: '1px solid #E2E8F0', background: '#fff', padding: '28px 16px 32px' }}>
        <div style={{ maxWidth: 1104, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div className="nh-strip">
            {[
              { t: 'Post a Case, Get Answers', b: 'X-rays, photos and one question. Dentists across India reply, and the best answers are marked helpful.', href: '/cases', cta: 'Browse Cases' },
              { t: 'Build Your Name', b: 'Your cases and follow-ups become a public profile patients find when they search your name.', href: '/experts', cta: 'Expert Profiles' },
              { t: 'Events and Courses', b: 'Exhibitions, seminars, study clubs and hands-on courses across India in one calendar.', href: '/events', cta: 'Events' },
              ...(jobsEnabled() ? [{ t: 'Dentist Jobs', b: 'Associate, consultant, locum and internship jobs from clinics, with hours and salary. Free to post and apply.', href: '/jobs', cta: 'See Jobs' }] : []),
            ].map(x => (
              <div key={x.t} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 15, fontWeight: 800, margin: 0, color: '#0F1923' }}>{x.t}</h2>
                <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>{x.b}</p>
                <Link href={x.href} style={{ fontSize: 13.5, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>{x.cta} →</Link>
              </div>
            ))}
          </div>
          {/* Crawlable links to every city domain (discovery layer). */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 700, marginRight: 6, color: '#0F1923' }}>Book a Dentist:</span>
            {allCities.map(c => (
              <a key={c.citySlug} href={`https://${c.domain}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '0 12px', borderRadius: 999, border: '1px solid #CBD5E1', background: '#fff', fontSize: 13, color: '#0F1923', textDecoration: 'none' }}>
                {c.cityName}
              </a>
            ))}
          </div>
        </div>
      </section>
    </NationalShell>
    </>
  )
}
