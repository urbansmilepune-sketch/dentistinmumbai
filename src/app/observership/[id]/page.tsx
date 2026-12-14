import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { jobsEnabled, loadObservershipCert } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const cert = jobsEnabled() ? await loadObservershipCert(id) : null
  if (!cert) return { title: { absolute: 'Certificate not found | dentistIN' }, robots: { index: false, follow: false } }
  const title = `${cert.observer.name}: ${cert.title} at ${cert.clinicName} | dentistIN`
  return {
    title: { absolute: title },
    description: `${cert.observer.name} observed ${cert.specialtyLabel} for ${cert.days} day${cert.days === 1 ? '' : 's'} at ${cert.clinicName}, ${cert.place}. Confirmed by the clinic on dentistIN.`,
    robots: { index: false, follow: false },
  }
}

// Certificate of Observership (12 Dec 2026). Made when the clinic taps
// Mark Completed. Public link so the observer can share it; kept out of Google.
export default async function ObservershipCertificate({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isNationalRequest())) notFound()
  if (!jobsEnabled()) notFound()
  const { id } = await params
  const cert = await loadObservershipCert(id)
  if (!cert) notFound()
  const viewer = await getViewerDentist()
  const mine = !!viewer && viewer.slug === cert.observer.slug
  const url = `${NATIONAL_ORIGIN}/observership/${cert.id}`
  const share = `https://wa.me/?text=${encodeURIComponent(`I completed a ${cert.title} at ${cert.clinicName}, ${cert.place}. ${url}`)}`

  return (
    <NationalShell badge="Jobs">
      <main style={{ ...ui.page, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section style={{ background: '#fff', border: '3px solid #EF8232', borderRadius: 18, padding: '28px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 800, fontSize: 20, color: '#1877F2' }}>dentist<span style={{ color: '#EF8232' }}>IN</span></div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#475569' }}>Certificate of Observership</div>
          <h1 style={{ ...ui.h1, margin: '6px 0 0' }}>{cert.observer.name}</h1>
          {cert.observer.college && <div style={{ fontSize: 14, color: '#475569' }}>{cert.observer.college}</div>}
          <p style={{ margin: '6px 0 0', fontSize: 16, color: '#0F172A' }}>
            observed <b>{cert.specialtyLabel === 'General' ? 'general dentistry' : cert.specialtyLabel}</b> for <b>{cert.days} day{cert.days === 1 ? '' : 's'}</b>
          </p>
          <p style={{ margin: 0, fontSize: 15, color: '#334155' }}>{cert.dateLine}</p>
          <p style={{ margin: '6px 0 0', fontSize: 15, color: '#334155' }}>
            at <b>{cert.clinicName}</b>, {cert.place}<br />
            hosted by {cert.host.slug ? <Link href={`/professional/${cert.host.slug}`} style={{ color: '#1877F2' }}>{cert.host.name}</Link> : cert.host.name}
          </p>
          <div style={{ fontSize: 12, color: '#64748B', marginTop: 8 }}>Confirmed by the clinic on dentistIN</div>
        </section>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a href={share} style={{ ...ui.btn, background: '#EF8232' }}>Share on WhatsApp</a>
          {cert.observer.slug && <Link href={`/professional/${cert.observer.slug}`} style={ui.btnGhost}>{mine ? 'See It on My Profile' : 'See Profile'}</Link>}
        </div>
      </main>
    </NationalShell>
  )
}
