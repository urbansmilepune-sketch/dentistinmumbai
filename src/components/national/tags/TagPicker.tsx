'use client'

// "Tagged In This Case" chips + Tag Colleagues button (approved mockup,
// screen 1). Up to 10 colleagues. Used on the case form.
import { useState } from 'react'
import TagSuggestions from './TagSuggestions'
import { useTagSearch, type TaggedPerson } from './useTagSearch'

export default function TagPicker({ people, onPeople, label = 'Tagged In This Case' }: { people: TaggedPerson[]; onPeople: (p: TaggedPerson[]) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const { people: found, loading } = useTagSearch(open ? q : null)
  const shown = found.filter(f => !people.some(p => p.id === f.id))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {people.map(p => (
          <span key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 4px 4px 10px', borderRadius: 16, background: '#EAF2FE', color: '#0F172A', fontSize: 13, fontWeight: 500 }}>
            {p.name}
            <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onPeople(people.filter(x => x.id !== p.id))}
              style={{ border: 'none', background: 'none', color: '#475569', fontSize: 16, width: 28, height: 28, cursor: 'pointer' }}>×</button>
          </span>
        ))}
        {people.length < 10 && (
          <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px', borderRadius: 18, background: '#fff', border: '1px solid #1877F2', color: '#1877F2', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" /></svg>
            Tag Colleagues
          </button>
        )}
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="tag-search" style={{ position: 'absolute', left: -9999 }}>Search Colleagues</label>
          <input id="tag-search" value={q} onChange={e => setQ(e.target.value)} autoFocus placeholder="Type a colleague's name"
            style={{ minHeight: 42, border: '1px solid #1877F2', borderRadius: 10, padding: '0 12px', fontSize: 15, fontFamily: 'var(--font-body)', color: '#0F172A' }} />
          <TagSuggestions people={shown} loading={loading} query={q}
            onPick={p => { onPeople([...people, { id: p.id, name: p.name }].slice(0, 10)); setQ('') }} />
        </div>
      )}
      <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.45 }}>Up to 10 colleagues. They get an alert. Patient details are never in the alert.</div>
    </div>
  )
}
