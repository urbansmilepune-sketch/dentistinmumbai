import Link from 'next/link'

// Home card from 1 December to 15 January: "Your 2026 on DentistIn is ready"
// (Year in Review, 6 Dec 2026).
export default function YearCard({ year, slug }: { year: number; slug: string }) {
  return (
    <Link href={`/year/${slug}?y=${year}`} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'linear-gradient(135deg, #0F1923 0%, #1E3A8A 100%)', color: '#fff', borderRadius: 14, padding: '14px 16px', textDecoration: 'none' }}>
      <span aria-hidden="true" style={{ fontSize: 28 }}>🎉</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15.5 }}>Your {year} on DentistIn</span>
        <span style={{ display: 'block', fontSize: 13, color: '#CBD5E1' }}>Colleagues you reached and helped this year. Ready to share.</span>
      </span>
      <span style={{ fontSize: 13, fontWeight: 800, padding: '8px 12px', borderRadius: 10, background: '#FCD34D', color: '#0F1923', whiteSpace: 'nowrap' }}>See My Year</span>
    </Link>
  )
}
