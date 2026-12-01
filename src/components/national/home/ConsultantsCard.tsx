import Link from 'next/link'

// "Find a visiting consultant" on the dentist home (1 Dec 2026). Shown once
// CONSULTANTS_ENABLED=true.
const CHIPS = [['endodontics', 'Endo'], ['implants', 'Implants'], ['orthodontics', 'Ortho'], ['oral-surgery', 'Oral surgery']]

export default function ConsultantsCard() {
  return (
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Link href="/consultants" style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923', textDecoration: 'none' }}>Find a visiting consultant</Link>
        <Link href="/consultants/requests" style={{ fontSize: 13, fontWeight: 600, color: '#1D4ED8', textDecoration: 'none' }}>My requests</Link>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {CHIPS.map(([s, l]) => (
          <Link key={s} href={`/consultants?s=${s}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 38, padding: '0 14px', borderRadius: 999, border: '1px solid #CBD5E1', fontSize: 13, fontWeight: 600, color: '#0F1923', textDecoration: 'none' }}>{l}</Link>
        ))}
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Book consultants who visit your area. They answer on WhatsApp. <Link href="/consultants/setup" style={{ color: '#1D4ED8', fontWeight: 600 }}>You visit clinics? List your days</Link></p>
    </section>
  )
}
