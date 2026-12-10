import Link from 'next/link'
import { LIVE_CITY_CONFIGS, OPENING_CITY_CONFIGS, CITY_CONFIGS, type CityConfig } from '@/config/cities'
import NationalShell from '../NationalShell'
import { jobsEnabled } from '@/lib/jobs'
import { STATE_PATHS, LIVE_DOTS, SOON_DOTS, VB_W, VB_H } from '../indiaMapData'
import { SPECIALTIES } from '@/lib/dentalSpecialties'
import LoginBox from './LoginBox'
import PatientsMenu from './PatientsMenu'

// dentistinindia.in home for signed-out visitors (Ashish's sketch, Nov 2026):
// India map + "India's first social platform for dentists" on the left, the
// dentist login on the right, "Register your profile" under it and "For
// patients" in the header. The strip under the fold stays public on purpose:
// it gives Google real text and crawlable links to every city site.
//
// No dentist/case counts and no "opening soon" (Ashish, 26 Nov 2026): every
// city domain works, and "coming soon" made dentists think they had to wait.
// Cities we don't own a domain for yet are simply not shown.

const PATIENT_TREATMENTS = ['implants', 'endodontics', 'orthodontics', 'cosmetic', 'periodontics', 'pediatric']

export default function NationalLanding() {
  const treatments = PATIENT_TREATMENTS
    .map(slug => SPECIALTIES.find(s => s.slug === slug))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map(s => ({ slug: s.slug, label: s.label }))
  const cities = LIVE_CITY_CONFIGS.slice(0, 10).map(c => ({ name: c.cityName, domain: c.domain }))

  const configs = CITY_CONFIGS as Record<string, CityConfig>
  const allCities = [...LIVE_CITY_CONFIGS, ...OPENING_CITY_CONFIGS]
  const dots = [...LIVE_DOTS, ...SOON_DOTS]
    .filter(d => configs[d.slug]?.domain)
    .map(d => ({ slug: d.slug, name: d.name, x: d.x, y: d.y, domain: configs[d.slug].domain }))

  return (
    <NationalShell hideNav right={<PatientsMenu treatments={treatments} cities={cities} />}>
      <style>{`
        .nh-login{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:40px;align-items:center;max-width:1200px;margin:0 auto;padding:32px 24px 28px}
        .nh-map{position:relative;min-height:640px}
        .nh-map svg{position:absolute;left:0;top:30px;height:610px;width:auto;max-width:100%}
        .nh-hero{position:absolute;left:55%;top:0;max-width:340px;display:flex;flex-direction:column;gap:12px}
        .nh-hero h1{font-size:36px}
        .nh-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px}
        .nh-ring{transform-box:fill-box;transform-origin:center;animation:nhring 2.4s ease-out infinite}
        @keyframes nhring{0%{transform:scale(1);opacity:.6}100%{transform:scale(3.2);opacity:0}}
        @media (prefers-reduced-motion:reduce){.nh-ring{animation:none;opacity:0}}
        @media (max-width:860px){
          .nh-login{grid-template-columns:1fr;gap:20px;padding:20px 16px}
          .nh-map{min-height:0;display:flex;flex-direction:column;gap:14px}
          .nh-map svg{position:static;height:300px;align-self:center}
          .nh-hero{position:static;max-width:none;order:-1;gap:8px}
          .nh-hero h1{font-size:28px}
          .nh-strip{grid-template-columns:1fr;gap:16px}
        }
      `}</style>

      <section className="nh-login">
        <div className="nh-map">
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} role="img" aria-label="Map of India showing DentistIn city sites">
            {STATE_PATHS.map(p => <path key={p.name} d={p.d} fill="#DCE5F2" stroke="#fff" strokeWidth={2} />)}
            {dots.map((d, i) => (
              <a key={d.slug} href={`https://${d.domain}`} aria-label={`Dentists in ${d.name}`}>
                <title>{`Dentists in ${d.name}`}</title>
                {/* A pulse on every fourth dot keeps 60+ cities from flickering. */}
                {i % 4 === 0 && <circle className="nh-ring" cx={d.x} cy={d.y} r={8} fill="none" stroke="#1D4ED8" strokeWidth={3} style={{ animationDelay: `${(i % 12) * 0.17}s` }} />}
                <circle cx={d.x} cy={d.y} r={8} fill="#1D4ED8" />
              </a>
            ))}
          </svg>
          <div className="nh-hero">
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em', margin: 0, color: '#0F1923', textWrap: 'balance' }}>
              India&apos;s first social platform for <span style={{ color: '#1D4ED8' }}>dentists</span>
            </h1>
            <p style={{ margin: 0, fontSize: 16, color: '#334155', lineHeight: 1.55 }}>
              Share cases, get second opinions from dentists across India, and build a name patients can find.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 13, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', margin: 0, color: '#334155' }}>Dentist Login</h2>
          <LoginBox />
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '16px 18px', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 14 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#78350F" strokeWidth="2" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /><path d="M19 3v4M21 5h-4" /></svg>
            <p style={{ margin: 0, fontSize: 13.5, color: '#78350F', lineHeight: 1.5 }}>
              <strong style={{ display: 'block', fontSize: 15, color: '#0F1923', marginBottom: 2 }}>
                Not a user yet? <Link href="/claim" style={{ color: '#1D4ED8' }}>Register Your Profile</Link>
              </strong>
              Already listed on a DentistIn city site? Your profile is waiting. Claim it in 2 minutes, free.
            </p>
          </div>
          {/* Jobs for signed-out visitors (Ashish, 10 Dec 2026, jobs-highlight screen 6). */}
          {jobsEnabled() && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 18px', background: '#FFF4EB', border: '1px solid #FBD3B0', borderRadius: 14 }}>
              <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
                <strong style={{ display: 'block', fontSize: 15, color: '#0F172A', marginBottom: 2 }}>Looking for a Dentist Job?</strong>
                Clinics post associate, consultant, locum and internship jobs here. New graduate? Make a free profile and turn on Open to Work to get alerts.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link href="/jobs" style={{ flex: '1 1 140px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 44, borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 800, fontSize: 14.5, textDecoration: 'none' }}>See Dentist Jobs</Link>
                <Link href="/for-dentists/login?next=/jobs/new" style={{ flex: '1 1 140px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 44, borderRadius: 10, background: '#EF8232', color: '#fff', fontWeight: 800, fontSize: 14.5, textDecoration: 'none' }}>Post a Job</Link>
              </div>
            </div>
          )}
        </div>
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
  )
}
