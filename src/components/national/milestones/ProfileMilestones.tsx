import Link from 'next/link'
import type { ProfileMilestone } from '@/lib/milestones'
import ProofMark from './ProofMark'

// Milestones strip on /professional/<slug> (6 Dec 2026): years in practice,
// clinic age and shared milestones. Birthdays never show here.

export default function ProfileMilestones({ items, isOwner }: { items: ProfileMilestone[]; isOwner: boolean }) {
  if (!items.length && !isOwner) return null
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923', margin: 0 }}>Milestones</h2>
        {isOwner && <Link href="/milestones" style={{ fontSize: 14, fontWeight: 700, color: '#0B6FB8', textDecoration: 'none', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{items.length ? 'Edit My Dates' : 'Add My Dates'}</Link>}
      </div>
      {items.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.5 }}>Add when you started practice and when your clinic opened. We remind you each year so colleagues can congratulate you.</p>
      ) : (
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
          {items.map(m => {
            const inner = (
              <>
                <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 22, color: '#0B6FB8', lineHeight: 1.1 }}>{m.big}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#0F1923', lineHeight: 1.3 }}>{m.label}</span>
                <span style={{ fontSize: 12, color: '#64748B' }}>{m.sub}{m.mark && <ProofMark proof={m.mark === 'Verified' ? 'verified' : 'self'} />}</span>
              </>
            )
            const box: React.CSSProperties = { flex: '0 0 150px', background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: '12px 12px', display: 'flex', flexDirection: 'column', gap: 4, textDecoration: 'none' }
            return m.id
              ? <Link key={m.id} href={`/milestone/${m.id}`} style={box}>{inner}</Link>
              : <div key={m.kind} style={box}>{inner}</div>
          })}
        </div>
      )}
    </section>
  )
}
