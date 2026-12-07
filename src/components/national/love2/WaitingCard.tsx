import Link from 'next/link'
import Avatar from '@/components/national/home/Avatar'
import type { WaitingItem } from '@/lib/waitingForYou'

// "Waiting for You" (6 Dec 2026, round 2): the first card on home, about the
// dentist, not the same feed for everyone. See src/lib/waitingForYou.ts.
export default function WaitingCard({ items, firstName }: { items: WaitingItem[]; firstName: string }) {
  if (!items.length) return null
  return (
    <section aria-label="Waiting for you" style={{ background: '#fff', border: '1px solid #BFDBFE', borderTop: '3px solid #0B6FB8', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F1923' }}>
        {items.length === 1 ? `Something Is Waiting for You, ${firstName}` : `${items.length} Things Are Waiting for You, ${firstName}`}
      </h2>
      {items.map((it, i) => (
        <Link key={it.key} href={it.href} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderTop: i ? '1px solid #F1F5F9' : 'none', textDecoration: 'none', color: '#0F1923' }}>
          <span style={{ position: 'relative', flex: 'none', display: 'inline-flex' }}>
            {it.person ? <Avatar name={it.person.name} photo={it.person.photo} size={40} /> : <span style={{ width: 40, height: 40, borderRadius: '50%', background: '#EFF6FF', display: 'inline-grid', placeItems: 'center', fontSize: 20 }}>{it.icon}</span>}
            {it.person && <span aria-hidden="true" style={{ position: 'absolute', right: -4, bottom: -4, fontSize: 15, lineHeight: 1 }}>{it.icon}</span>}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>{it.text}</span>
            {it.sub && <span style={{ display: 'block', fontSize: 12.5, color: '#64748B', lineHeight: 1.45, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.sub}</span>}
          </span>
          <span style={{ flex: 'none', fontSize: 13, fontWeight: 700, color: '#0B6FB8', border: '1px solid #BFDBFE', background: '#EFF6FF', borderRadius: 999, padding: '6px 12px', whiteSpace: 'nowrap' }}>{it.cta}</span>
        </Link>
      ))}
    </section>
  )
}
