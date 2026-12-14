import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import ConsultantAvatar, { VerifiedPill } from '@/components/national/consultants/ConsultantAvatar'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { WEEKDAYS, consultantsEnabled, fmtWindow, loadConsultantBySlug, loadViewerClinic, slotsFor, specialtyLabel } from '@/lib/consultants'
import RequestForm from './RequestForm'
import ProfileRecs from '@/components/national/recommend/ProfileRecs'
import { feeLabel, feeUnitLabel, inr } from '@/lib/consultantFees'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Visiting Consultant | Dentist In India' },
  robots: { index: false, follow: false },
}

// A consultant's profile for GPs, with the request form (screens 2 and 3 of
// the approved mockup).
export default async function ConsultantPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const { slug } = await params
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/consultants/${slug}`} title="Visiting consultants are for dentists" />
  if (!consultantsEnabled()) {
    return (
      <NationalShell badge="Consultants">
        <main style={{ ...ui.page, maxWidth: 640 }}>
          <div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>Consultant requests open soon. <Link href="/consultants/setup" style={{ color: '#1D4ED8', fontWeight: 700 }}>List Your Own Visit Days</Link></p></div>
        </main>
      </NationalShell>
    )
  }

  const clinic = await loadViewerClinic(viewer.id)
  const { card, paused } = await loadConsultantBySlug(slug, clinic)
  if (!card) notFound()
  const self = card.id === viewer.id
  const { slots } = slotsFor(card.days, clinic, 3)
  const stat = (n: string | number, l: string) => (
    <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '10px 6px', textAlign: 'center', fontSize: 12, color: '#64748B' }}>
      <b style={{ display: 'block', fontFamily: 'var(--font-heading)', fontSize: 18, color: '#0F1923' }}>{n}</b>{l}
    </div>
  )

  return (
    <NationalShell badge="Consultants">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href="/consultants" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>‹ All Consultants</Link>
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <ConsultantAvatar name={card.name} photo={card.photo} size={64} />
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h1 style={{ ...ui.h1, fontSize: 22, margin: 0 }}>{drName(card.name)}</h1>
              <span style={{ fontSize: 13.5, color: '#475569' }}>{[card.specialties.map(specialtyLabel).join(', '), card.qualifications].filter(Boolean).join(' · ')}</span>
              <span><VerifiedPill long /></span>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {stat(card.gpCount, 'GPs work with')}
            {stat(card.caseCount, 'cases shared')}
            {stat(card.km != null ? `${card.km.toFixed(1)} km` : '—', 'from your clinic')}
          </div>
          {card.note && <p style={{ ...ui.sub, margin: 0 }}>{card.note}</p>}
          <div>
            <h2 style={{ ...ui.h2, fontSize: 15, marginBottom: 6 }}>Visits</h2>
            {card.days.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '6px 14px', fontSize: 14 }}>
                {card.days.map((d, i) => (
                  <span key={i} style={{ display: 'contents' }}>
                    <b>{WEEKDAYS[d.weekday]}</b><span>{d.area_name} · {fmtWindow(d.start_time, d.end_time)}</span>
                  </span>
                ))}
              </div>
            ) : <p style={{ ...ui.sub, margin: 0 }}>No clinic visits listed.</p>}
            {card.takes_referrals && (
              <p style={{ fontSize: 13.5, color: '#475569', margin: '8px 0 0' }}>Also sees referred patients at {card.clinic_name || 'their clinic'}{card.area_name ? `, ${card.area_name}` : ''}.</p>
            )}
          </div>
          <div>
            <h2 style={{ ...ui.h2, fontSize: 15, marginBottom: 6 }}>Fees</h2>
            {card.fees.length ? (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {card.fees.map(f => (
                  <div key={f.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderTop: '1px solid #F1F5F9', fontSize: 14 }}>
                    <span>{f.name}<span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{f.amount != null ? feeUnitLabel(f) : 'Ask on Request'}</span></span>
                    <b style={{ whiteSpace: 'nowrap', color: f.amount == null ? '#64748B' : '#0F1923' }}>{f.amount == null ? 'Ask' : f.type === 'percent' ? feeLabel(f) : `from ${feeLabel(f)}`}</b>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderTop: '1px solid #F1F5F9', fontSize: 14 }}>
                  <span>Visit charge<span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>per trip</span></span>
                  <b>{card.visitCharge ? inr(card.visitCharge) : 'None'}</b>
                </div>
              </div>
            ) : <p style={{ ...ui.sub, margin: 0 }}>Fees: ask when you request.</p>}
            <p style={{ fontSize: 12.5, color: '#64748B', margin: '6px 0 0' }}>{card.openToNegotiation ? 'Open to negotiation. ' : 'Fixed fees, no negotiation. '}Only dentists see these, never patients.</p>
          </div>
          <Link href={`/professional/${card.slug}`} style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>Cases and Profile ›</Link>
        </section>

        <ProfileRecs dentist={{ id: card.id, name: card.name, slug: card.slug }} viewerId={viewer.id} showGiven={false} />

        {self ? (
          <div style={{ ...ui.card, background: '#EFF6FF', borderColor: '#BFDBFE' }}>
            <p style={{ margin: '0 0 10px', fontSize: 14.5 }}>This is how GPs see you.</p>
            <Link href="/consultants/setup" style={ui.btn}>Edit My Consultant Profile</Link>
          </div>
        ) : paused ? (
          <div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>{drName(card.name)} is not taking new requests right now.</p></div>
        ) : (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>Request a Visit</h2>
            <RequestForm consultantId={card.id} consultantName={drName(card.name)} takesReferrals={card.takes_referrals}
              canVisit={card.days.length > 0} slots={slots} clinicLabel={[clinic?.clinic_name, clinic?.area_name].filter(Boolean).join(', ')}
              fees={card.fees} visitCharge={card.visitCharge} openToNegotiation={card.openToNegotiation} />
          </section>
        )}
      </main>
    </NationalShell>
  )
}
