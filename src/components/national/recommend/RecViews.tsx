// Read-only views of dentist recommendations (approved mockup,
// recommendations/mockup.html): the "Recommended by N" line on list cards,
// the full list on a consultant's profile, and "X recommends" on a profile.

import Link from 'next/link'
import Avatar from '@/components/national/home/Avatar'
import { detailLine, type GivenRec, type ItemSummary, type Rec } from '@/lib/recommendations'

export function RecSummaryLine({ s, showQuote = true }: { s: ItemSummary; showQuote?: boolean }) {
  if (!s.count) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ display: 'inline-flex' }}>
          {s.faces.map((f, i) => (
            <span key={f.id} style={{ marginLeft: i ? -8 : 0, borderRadius: '50%', boxShadow: '0 0 0 2px #fff', display: 'inline-flex' }}>
              <Avatar name={f.name} photo={f.photo} size={24} />
            </span>
          ))}
        </span>
        <span style={{ fontSize: 13, color: '#0F1923' }}>
          <b>Recommended by {s.count} dentist{s.count === 1 ? '' : 's'}</b>
          {s.followed > 0 && <span style={{ color: '#475569' }}> · {s.followed} you follow</span>}
        </span>
      </div>
      {showQuote && s.top && (
        <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.5 }}>
          &ldquo;{s.top.reason}&rdquo; <Link href={`/professional/${s.top.by.slug}`} style={{ color: '#475569', textDecoration: 'none', fontWeight: 600 }}>{s.top.by.name}</Link>
        </div>
      )}
    </div>
  )
}

/** Every recommendation for one item, with each person's connection. */
export function RecList({ recs }: { recs: Rec[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {recs.map((r, i) => (
        <div key={r.id} style={{ display: 'flex', gap: 10, padding: '12px 0', borderTop: i ? '1px solid #F1F5F9' : 'none' }}>
          <Link href={`/professional/${r.by.slug}`} aria-label={r.by.name} style={{ display: 'inline-flex', alignSelf: 'flex-start' }}><Avatar name={r.by.name} photo={r.by.photo} size={36} /></Link>
          <div style={{ minWidth: 0 }}>
            <Link href={`/professional/${r.by.slug}`} style={{ fontSize: 14, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{r.by.name}</Link>
            <div style={{ fontSize: 12.5, color: r.connection === 'none' ? '#64748B' : '#92400E' }}>{detailLine({ used_how: r.usedHow, connection: r.connection })}{r.connection === 'paid' ? ' · not counted' : ''}</div>
            <p style={{ margin: '4px 0 0', fontSize: 14, color: '#334155', lineHeight: 1.55, overflowWrap: 'anywhere' }}>&ldquo;{r.reason}&rdquo;</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** "Dr X recommends": courses, events and consultants this dentist vouches for. */
export function GivenList({ recs }: { recs: GivenRec[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {recs.filter(r => r.item).map(r => (
        <Link key={r.id} href={r.item!.href} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 10, border: '1px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', textDecoration: 'none', color: '#0F1923' }}>
          <span style={{ width: 36, height: 36, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', fontSize: 10.5, fontWeight: 800, color: '#fff', background: r.itemType === 'consultant' ? '#7C3AED' : r.item!.sub.startsWith('Course') ? '#0F766E' : '#0369A1' }}>
            {r.itemType === 'consultant' ? 'DR' : r.item!.sub.startsWith('Course') ? 'CRS' : 'EVT'}
          </span>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>{r.item!.title}</span>
            <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{r.item!.sub} · {detailLine({ used_how: r.usedHow, connection: r.connection })}</span>
            <span style={{ display: 'block', fontSize: 13, color: '#334155', marginTop: 3, overflowWrap: 'anywhere' }}>&ldquo;{r.reason}&rdquo;</span>
          </span>
        </Link>
      ))}
    </div>
  )
}
