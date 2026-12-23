import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import JobCard from '@/components/national/jobs/JobCard'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { JOB_EXPERIENCE, JOB_ROLES, JOB_SPECIALTIES, jobsEnabled, listOpenJobs, openJobCities } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

type SP = { city?: string; role?: string; spec?: string; exp?: string }

// The bare /jobs is indexed, and so is a city-only view that has open jobs
// ("dentist job in pune" already ranks a job page at position 5, GSC 23 Dec
// 2026). Any other filter combination points back to /jobs.
export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams
  const used = Object.entries(sp).filter(([, v]) => typeof v === 'string' && v !== '').map(([k]) => k)
  const on = jobsEnabled()
  const cityOnly = used.length === 1 && used[0] === 'city'
  const city = cityOnly && on ? (await openJobCities()).find(c => c.slug === sp.city) : undefined
  if (city) {
    const title = `Dentist Jobs in ${city.name}: Associate, Consultant and Locum | DentistIn India`
    return {
      title: { absolute: title },
      description: `${city.count} open dentist job${city.count === 1 ? '' : 's'} in ${city.name}, posted by clinics on DentistIn: associate dentist, visiting consultant, locum and internships, with working hours and salary. Apply free with your profile.`,
      alternates: { canonical: `${NATIONAL_ORIGIN}/jobs?city=${encodeURIComponent(city.slug)}` },
      robots: { index: true, follow: true },
    }
  }
  return {
    title: { absolute: 'Dentist Jobs in India: Associate, Consultant, Locum and BDS Jobs | DentistIn India' },
    description: 'Jobs for dentists posted by clinics on DentistIn: associate dentist, visiting consultant, locum, BDS and MDS openings, teaching and internships, with working hours and salary. Apply free with your profile.',
    alternates: { canonical: `${NATIONAL_ORIGIN}/jobs` },
    robots: { index: on && used.length === 0, follow: true },
  }
}

// /jobs: the dentist jobs board (approved by Ashish 4 Dec 2026,
// job-posts/mockup.html). Anyone can read it (and Google lists the jobs);
// applying needs a free DentistIn sign-in. Never on the patient city sites.
export default async function JobsPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const viewer = await getViewerDentist()

  if (!jobsEnabled()) {
    return (
      <NationalShell badge="Jobs">
        <main style={{ ...ui.page, maxWidth: 640 }}>
          <div style={{ ...ui.card, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={ui.pill('#EFF6FF', '#1D4ED8')}>Opening Soon</span>
            <h1 style={{ ...ui.h1, fontSize: 24 }}>Dentist Jobs</h1>
            <p style={ui.sub}>Clinics will post associate, consultant and locum jobs here, with working hours and salary. Turn on Open to Work on your profile and we&apos;ll tell you when one near you opens.</p>
          </div>
        </main>
      </NationalShell>
    )
  }

  const filters = {
    city: typeof sp.city === 'string' ? sp.city : null,
    role: JOB_ROLES.some(r => r.slug === sp.role) ? sp.role! : null,
    specialty: JOB_SPECIALTIES.some(s => s.slug === sp.spec) ? sp.spec! : null,
    experience: JOB_EXPERIENCE.some(s => s.slug === sp.exp) ? sp.exp! : null,
  }
  const [{ jobs }, cities] = await Promise.all([listOpenJobs(filters, viewer?.id || null), openJobCities()])
  const href = (patch: Partial<SP>) => {
    const u = new URLSearchParams()
    const next = { city: filters.city, role: filters.role, spec: filters.specialty, exp: filters.experience, ...patch }
    for (const [k, v] of Object.entries(next)) if (v) u.set(k, v)
    const q = u.toString()
    return q ? `/jobs?${q}` : '/jobs'
  }
  const cityName = cities.find(c => c.slug === filters.city)?.name

  return (
    <NationalShell badge="Jobs">
      <main style={{ ...ui.page, maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Banner with Find a Job / Post a Job (Ashish, 10 Dec 2026, jobs-highlight screen 5). */}
        <section style={{ background: 'linear-gradient(160deg, #1877F2 0%, #0B4FA8 100%)', color: '#fff', borderRadius: 16, padding: 'clamp(18px, 3vw, 28px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h1 style={{ ...ui.h1, color: '#fff', margin: 0 }}>Dentist Jobs{cityName ? ` in ${cityName}` : ' in India'}</h1>
            <p style={{ margin: '6px 0 0', fontSize: 15, color: '#DCEBFF', maxWidth: 560 }}>Associate, consultant, locum and internship jobs posted by clinics on dentistIN, with working hours and salary. Free to post, free to apply.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a href="#open-jobs" style={{ flex: '1 1 150px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 46, borderRadius: 10, background: '#fff', color: '#1877F2', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>Find a Job</a>
            <Link href={viewer ? '/jobs/new' : '/for-dentists/login?next=/jobs/new'} style={{ flex: '1 1 150px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 46, borderRadius: 10, background: '#EF8232', color: '#fff', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>Post a Job</Link>
          </div>
          {viewer && <Link href="/jobs/mine" style={{ alignSelf: 'flex-start', color: '#fff', fontSize: 14, fontWeight: 700 }}>My Jobs</Link>}
        </section>

        <nav aria-label="Filter jobs" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {cities.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Link href={href({ city: undefined })} style={ui.chip(!filters.city)}>All Cities</Link>
              {cities.map(c => <Link key={c.slug} href={href({ city: c.slug })} style={ui.chip(filters.city === c.slug)}>{c.name} · {c.count}</Link>)}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link href={href({ role: undefined })} style={ui.chip(!filters.role)}>All Roles</Link>
            {JOB_ROLES.map(r => <Link key={r.slug} href={href({ role: r.slug })} style={ui.chip(filters.role === r.slug)}>{r.label}</Link>)}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link href={href({ spec: undefined })} style={ui.chip(!filters.specialty)}>Any Specialisation</Link>
            {JOB_SPECIALTIES.map(s => <Link key={s.slug} href={href({ spec: s.slug })} style={ui.chip(filters.specialty === s.slug)}>{s.label}</Link>)}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link href={href({ exp: undefined })} style={ui.chip(!filters.experience)}>Any Experience</Link>
            {JOB_EXPERIENCE.filter(e => e.slug !== 'any').map(s => <Link key={s.slug} href={href({ exp: s.slug })} style={ui.chip(filters.experience === s.slug)}>{s.label}</Link>)}
          </div>
        </nav>

        <p id="open-jobs" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#64748B', scrollMarginTop: 80 }}>{jobs.length} open job{jobs.length === 1 ? '' : 's'} · newest first</p>
        {jobs.length === 0 ? (
          <div style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>No jobs here yet</h2>
            <p style={ui.sub}>Turn on Open to Work on your profile and we&apos;ll tell you when a matching job opens. Hiring? Post your job free.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: 10 }}>
            {jobs.map(j => <JobCard key={j.id} job={j} isNew={j.isNew} />)}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>DentistIn never charges dentists to apply. If anyone asks you for money for a job, report it.</p>
      </main>
    </NationalShell>
  )
}
