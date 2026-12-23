'use client'

// The "Tag A Colleague" list under a text box or the Tag Colleagues search
// (approved mockup, screen 1). Not on dentistIN yet → invite link.
import Link from 'next/link'
import Avatar from '@/components/national/home/Avatar'
import type { TagCandidate } from './useTagSearch'

export default function TagSuggestions({ people, loading, query, onPick }: { people: TagCandidate[]; loading: boolean; query: string; onPick: (p: TagCandidate) => void }) {
  return (
    <div role="listbox" aria-label="Tag A Colleague" style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 8px 24px rgba(15,23,42,0.10)', overflow: 'hidden' }}>
      <div style={{ padding: '8px 12px', fontSize: 12, fontWeight: 600, color: '#475569' }}>Tag A Colleague</div>
      {people.map((p, i) => (
        <button key={p.id} type="button" role="option" aria-selected={i === 0}
          onMouseDown={e => e.preventDefault()} onClick={() => onPick(p)}
          style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 52, padding: '8px 12px', border: 'none', background: i === 0 ? '#EAF2FE' : '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body)' }}>
          <Avatar name={p.name} photo={p.photo} size={34} />
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#0F172A' }}>{p.name}</span>
            <span style={{ fontSize: 12, color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[p.line, p.follow ? 'You Follow' : ''].filter(Boolean).join(' · ')}</span>
          </span>
        </button>
      ))}
      {!loading && people.length === 0 && (
        <div style={{ padding: '6px 12px 10px', fontSize: 13, color: '#475569' }}>{query ? `No colleague called "${query}" can be tagged.` : 'Type a name to find a colleague.'}</div>
      )}
      <Link href="/professional/me#invite" style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, padding: '8px 12px', borderTop: '1px solid #E2E8F0', textDecoration: 'none', color: '#0F172A' }}>
        <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', border: '1.5px dashed #94A3B8', display: 'inline-grid', placeItems: 'center', color: '#475569', fontSize: 18 }}>+</span>
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Not on dentistIN yet?</span>
          <span style={{ fontSize: 12, color: '#475569' }}>Invite them, then tag them when they join</span>
        </span>
      </Link>
    </div>
  )
}
