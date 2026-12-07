import Link from 'next/link'
import Avatar from '@/components/national/home/Avatar'
import type { SeniorCase } from '@/lib/seniors'

// "From Our Seniors" (6 Dec 2026, round 2): newest cases by the senior
// dentists the team invited. See src/lib/seniors.ts.
export default function SeniorsCard({ cases }: { cases: SeniorCase[] }) {
  if (!cases.length) return null
  return (
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderTop: '3px solid #7C3AED', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923' }}>From Our Seniors</h2>
        <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Cases shared by senior dentists. Ask them anything in the replies.</p>
      </div>
      {cases.map((c, i) => (
        <Link key={c.id} href={c.href} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 0', borderTop: i ? '1px solid #F1F5F9' : 'none', textDecoration: 'none', color: '#0F1923' }}>
          <Avatar name={c.senior.name} photo={c.senior.photo} size={40} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>{c.title}</span>
            <span style={{ display: 'block', fontSize: 12.5, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {c.senior.name}{c.specialty ? ` · ${c.specialty}` : ''} · {c.replies} repl{c.replies === 1 ? 'y' : 'ies'}
            </span>
          </span>
          <span aria-hidden="true" style={{ color: '#94A3B8' }}>›</span>
        </Link>
      ))}
      <Link href="/seniors" style={{ fontSize: 13.5, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>Meet Our Seniors →</Link>
    </section>
  )
}
