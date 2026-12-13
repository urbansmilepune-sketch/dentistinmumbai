import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import ConsultantAvatar, { VerifiedPill } from '@/components/national/consultants/ConsultantAvatar'
import InviteForm from '@/components/national/consultants/InviteForm'
import { feeLabel } from '@/lib/consultantFees'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { CONSULTANT_SPECIALTIES, WEEKDAYS, consultantsEnabled, fmtDate, listConsultants, loadViewerClinic, specialtyLabel } from '@/lib/consultants'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Find a visiting consultant | Dentist In India' },
  robots: { index: false, follow: false },
}

// Find a visiting consultant (1 Dec 2026, mockup approved by Ashish).
// GP dentists see verified consultants of one specialty in their city.
// Order is never paid: visits your area, next visit date, then distance.
export default async function ConsultantsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const spec = CONSULTANT_SPECIALTIES.find(s => s.slug === sp.s)?.slug || 'endodontics'
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/consultants?s=${spec}`} title="Find a visiting consultant is for dentists" />

  if (!consultantsEnabled()) {
    return (
      <NationalShell badge="Consultants">
        <main style={{ ...ui.page, maxWidth: 640 }}>
          <div style={{ ...ui.card, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={ui.pill('#EFF6FF', '#1D4ED8')}>Opening Soon in Pune</span>
            <h1 style={{ ...ui.h1, fontSize: 24 }}>Find a Visiting Consultant</h1>
            <p style={ui.sub}>Book endodontists, implantologists, orthodontists and oral surgeons who already visit your area, in four taps. They answer on WhatsApp.</p>
            <p style={ui.sub}>Are you a consultant who visits clinics? List your visit days now and be among the first GPs see.</p>
            <Link href="/consultants/setup" style={{ ...ui.btn, alignSelf: 'flex-start' }}>List My Visit Days</Link>
          </div>
        </main>
      </NationalShell>
    )
  }

  const clinic = await loadViewerClinic(viewer.id)
  const { ready, items } = clinic ? await listConsultants(clinic, spec) : { ready: true, items: [] }
  const short = CONSULTANT_SPECIALTIES.find(s => s.slug === spec)?.short.toLowerCase() || 'consultant'
  const where = [clinic?.clinic_name, clinic?.area_name].filter(Boolean).join(', ')

  return (
    <NationalShell badge="Consultants">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h1 style={ui.h1}>Find a Visiting Consultant</h1>
          <p style={ui.sub}>Consultants who visit clinics near you. Pick a day and send a request; they answer on WhatsApp.</p>
        </div>
        {where && (
          <div style={{ background: '#F1F5F9', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}>Near <b>{where}</b></div>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CONSULTANT_SPECIALTIES.map(s => (
            <Link key={s.slug} href={`/consultants?s=${s.slug}`} style={ui.chip(s.slug === spec)} aria-current={s.slug === spec ? 'page' : undefined}>{s.short}</Link>
          ))}
        </div>

        {!ready ? (
          <div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>Consultant search opens soon.</p></div>
        ) : items.length === 0 ? (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>No {short} consultants near you yet</h2>
            <p style={{ ...ui.sub, margin: 0 }}>Know one you already call? Invite them. When they list their days, you can book them here.</p>
            <InviteForm role="consultant" defaultSpecialty={spec} />
          </section>
        ) : (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#64748B' }}>{items.length} {specialtyLabel(spec).toLowerCase()}{items.length > 1 ? 's' : ''} in your city</p>
            {items.map(c => (
              <Link key={c.id} href={`/consultants/${c.slug}?s=${spec}`} style={{ ...ui.card, padding: 14, display: 'flex', gap: 12, textDecoration: 'none', color: '#0F1923' }}>
                <ConsultantAvatar name={c.name} photo={c.photo} />
                <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15.5 }}>{drName(c.name)}</span>
                    <VerifiedPill />
                  </span>
                  <span style={{ fontSize: 13, color: '#64748B' }}>
                    {[c.qualifications, c.km != null ? `${c.km.toFixed(1)} km` : null, c.gpCount ? `works with ${c.gpCount} GP${c.gpCount > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}
                  </span>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {c.next
                      ? <>Next visit{c.visitsYourArea ? ' near you' : ''}: <span style={{ color: '#1877F2' }}>{fmtDate(c.next.date)}</span> · {c.next.window} · {c.next.area}</>
                      : c.takes_referrals ? <>Takes patients at their clinic{c.area_name ? `, ${c.area_name}` : ''}</> : null}
                  </span>
                  {c.fees.some(f => f.amount != null) && (
                    <span style={{ fontSize: 12.5, color: '#475569' }}>{c.fees.filter(f => f.amount != null).slice(0, 2).map(f => `${f.name} ${f.type === 'percent' ? feeLabel(f) : `from ${feeLabel(f)}`}`).join(' · ')}</span>
                  )}
                  {c.days.length > 1 && (
                    <span style={{ fontSize: 12.5, color: '#64748B' }}>Visits {Array.from(new Set(c.days.map(d => WEEKDAYS[d.weekday]))).join(', ')}</span>
                  )}
                </span>
              </Link>
            ))}
          </section>
        )}

        <p style={{ margin: 0, fontSize: 12.5, color: '#64748B', borderLeft: '3px solid #E2E8F0', paddingLeft: 10 }}>
          Sorted by who visits your area, the next visit date, then distance. Nobody pays to appear higher, and fees never change the order. Fees are agreed between you and the consultant; DentistIn takes nothing.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          <Link href="/consultants/requests" style={ui.btnGhost}>My Requests</Link>
          <Link href="/consultants/setup" style={ui.btnGhost}>I&apos;m a consultant: my profile and fees</Link>
        </div>
        {items.length > 0 && (
          <details style={ui.card}>
            <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 15 }}>Your usual consultant isn&apos;t here? Invite them</summary>
            <div style={{ marginTop: 12 }}><InviteForm role="consultant" defaultSpecialty={spec} /></div>
          </details>
        )}
      </main>
    </NationalShell>
  )
}
