// Daily MDS Question card on the signed-in home (12 Dec 2026, mockup screen
// 1): first on the student home, above the feed. The orange streak pill is
// the thing they protect every day.
import Link from 'next/link'
import type { DailyView } from '@/lib/mdsDaily'

export default function HomeMdsCard({ v }: { v: DailyView }) {
  const daily = v.items.filter(i => i.kind === 'daily')
  const done = daily.filter(i => i.answered).length
  const weekly = v.items.find(i => i.kind === 'weekly')
  const allDone = daily.length > 0 && done === daily.length
  const subjects = daily.map(i => i.question.subjectLabel).join(' and ')
  return (
    <section aria-label="Daily MDS Question" style={{ background: '#0F172A', color: '#fff', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16 }}>Today’s MDS Questions</h2>
        {v.streak.current > 0 && <span style={{ background: '#EF8232', fontSize: 12, fontWeight: 800, padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>{v.streak.current}-Day Streak</span>}
      </div>
      <p style={{ margin: 0, fontSize: 13, color: '#94A3B8' }}>
        {daily.length ? `${subjects} · ${done} of ${daily.length} done` : 'Today’s questions are on their way.'}
        {weekly && !weekly.answered ? ' · Weekly Case open' : ''}
      </p>
      <Link href="/mds" style={{ minHeight: 44, borderRadius: 10, background: allDone ? 'rgba(255,255,255,.12)' : '#EF8232', color: '#fff', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
        {allDone ? 'See Explanations and Ranking' : done ? 'Answer the Next One' : 'Answer Now'}
      </Link>
    </section>
  )
}
