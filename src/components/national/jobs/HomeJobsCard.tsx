// Jobs card on the signed-in dentist home (Ashish, 10 Dec 2026,
// jobs-highlight/mockup.html screen 4): the 2 newest open jobs near the
// dentist with Find a Job and Post a Job. Clinic owners see Post a Job first;
// students only search. Same data as the app's Home card (homeJobs).
import Link from 'next/link'
import type { HomeJobs } from '@/lib/jobs'

const btn = (bg: string): React.CSSProperties => ({ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 44, borderRadius: 10, background: bg, color: '#fff', fontWeight: 800, fontSize: 14.5, textDecoration: 'none' })

export default function HomeJobsCard({ jobs, kind }: { jobs: HomeJobs; kind: 'clinic' | 'no_clinic' | 'student' }) {
  const owner = kind === 'clinic'
  const find = <Link key="find" href="/jobs" style={btn('#1877F2')}>{jobs.top.length ? 'Find a Job' : 'See Jobs'}</Link>
  const post = <Link key="post" href="/jobs/new" style={btn('#EF8232')}>Post a Job</Link>
  return (
    <section aria-label="Dentist jobs" style={{ background: '#fff', border: '2px solid #1877F2', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 9, background: '#1877F2', display: 'grid', placeItems: 'center', flex: 'none' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
        </span>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F172A' }}>{owner ? 'Dentist Jobs' : 'Jobs for You'}</h2>
        {jobs.newCount ? <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: '#EF8232', borderRadius: 999, padding: '2px 8px' }}>{jobs.newCount} New</span> : null}
      </div>
      {jobs.top.length ? jobs.top.map((j, i) => (
        <Link key={j.id} href={j.href} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '6px 0', borderTop: i ? '1px solid #EEF2F7' : 'none', textDecoration: 'none', color: '#0F172A' }}>
          <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 10, background: '#E7F0FE', color: '#1877F2', fontWeight: 800, fontSize: 13, display: 'grid', placeItems: 'center', flex: 'none' }}>
            {j.clinicName.split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase()}
          </span>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 700, fontSize: 14.5 }}>{j.title}</span>
            <span style={{ display: 'block', fontSize: 12.5, color: '#64748B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.clinicName} · {j.place}</span>
            <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700 }}>{j.payLine}</span>
          </span>
        </Link>
      )) : (
        <p style={{ margin: 0, fontSize: 14, color: '#334155' }}>
          {owner ? 'No open jobs near you yet. Hiring? Post one free and Open to Work dentists nearby get an alert.' : 'No open jobs near you yet. We’ll tell you when a clinic near you is hiring.'}
        </p>
      )}
      {!jobs.nearby && jobs.top.length ? <p style={{ margin: 0, fontSize: 12, color: '#94A3B8' }}>None in your city yet, so these are from other cities.</p> : null}
      <div style={{ display: 'flex', gap: 8 }}>{kind === 'student' ? find : owner ? [post, find] : [find, post]}</div>
    </section>
  )
}
