import Link from 'next/link'
import type { WeekWinner } from '@/lib/contests'

// Week's Best on the dentist Home (weekly challenge, 9 Dec 2026, mockup
// 4CPPop7jQqfzh9H7DZqTpQ): last week's winners, shown for the 7 days after
// Sunday 8 PM, so the winner is seen by everyone. Profile photo, name and
// entry title only; the case opens on its own page.
export default function WeekBestCard({ winners, viewerId }: { winners: WeekWinner[]; viewerId?: string | null }) {
  if (!winners.length) return null
  return (
    <section aria-label="Week's Best" style={{ background: '#fff', border: '2px solid #EF8232', borderRadius: 14, overflow: 'hidden' }}>
      <div style={{ background: '#EF8232', color: '#0F172A', padding: '8px 14px', fontSize: 13.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21l1.5-7L2 9.3l7-.8z" fill="#0F172A" /></svg>
        Week&apos;s Best · {winners[0].weekLabel}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {winners.map((w, i) => (
          <div key={w.entryId} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderTop: i ? '1px solid #E2E8F0' : 'none' }}>
            {w.photo
              // eslint-disable-next-line @next/next/no-img-element -- profile photo from Cloudinary
              ? <img src={w.photo} alt="" width={48} height={48} style={{ width: 48, height: 48, borderRadius: 24, objectFit: 'cover', flex: 'none' }} />
              : <span aria-hidden style={{ width: 48, height: 48, borderRadius: 24, background: '#0F172A', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, flex: 'none' }}>{w.name.replace(/^Dr\.?\s+/i, '').slice(0, 1).toUpperCase()}</span>}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>{w.typeName.replace(/of the Month/i, 'of the Week')}</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>{w.dentistId === viewerId ? 'You won!' : w.name}{w.cityName ? <span style={{ fontWeight: 500, color: '#475569' }}> · {w.cityName}</span> : null}</div>
              <div style={{ fontSize: 13.5, color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{w.title} · {w.likes} likes</div>
            </div>
            <Link href={w.caseHref || w.href} style={{ flex: 'none', minHeight: 40, padding: '0 14px', display: 'inline-flex', alignItems: 'center', borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 13.5, textDecoration: 'none' }}>
              {w.caseHref ? 'See Case' : 'See Photo'}
            </Link>
          </div>
        ))}
        <Link href="/contests?view=week" style={{ borderTop: '1px solid #E2E8F0', padding: '12px 14px', fontSize: 13.5, fontWeight: 700, color: '#1877F2', textDecoration: 'none' }}>
          Enter This Week&apos;s Challenge
        </Link>
      </div>
    </section>
  )
}
