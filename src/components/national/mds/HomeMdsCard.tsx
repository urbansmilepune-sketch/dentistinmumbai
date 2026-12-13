// Daily MDS Question card on the signed-in home (12 Dec 2026, mockup screen
// 1): first on the student home, above the feed. The orange streak pill is
// the thing they protect every day.
import Link from 'next/link'
import type { DailyView } from '@/lib/mdsDaily'

export default function HomeMdsCard({ v }: { v: DailyView }) {
  const q = v.question
  return (
    <section aria-label="Daily MDS Question" style={{ background: '#0F172A', color: '#fff', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16 }}>Today’s MDS Question</h2>
        {v.streak.current > 0 && <span style={{ background: '#EF8232', fontSize: 12, fontWeight: 800, padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>{v.streak.current}-Day Streak</span>}
      </div>
      <p style={{ margin: 0, fontSize: 13, color: '#94A3B8' }}>
        {q ? `${q.subjectLabel} · takes 30 seconds` : 'Today’s question is on its way.'}
        {v.answered ? ` · You answered${v.answered.right ? ' right' : ''}` : ''}
      </p>
      <Link href="/mds" style={{ minHeight: 44, borderRadius: 10, background: v.answered ? 'rgba(255,255,255,.12)' : '#EF8232', color: '#fff', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
        {v.answered ? 'See Explanation and Ranking' : 'Answer Now'}
      </Link>
    </section>
  )
}
