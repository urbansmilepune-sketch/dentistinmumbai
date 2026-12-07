'use client'

// "Say Thanks" under a colleague's reply (6 Dec 2026, features dentists
// will love). One tap opens three quick notes and a box for their own words;
// Send thanks the dentist, who gets an alert and a line on their profile
// ("Helped N colleagues"). Thanks can't be taken back.

import { useState } from 'react'
import { QUICK_NOTES, NOTE_MAX } from '@/lib/thanksShared'

export default function SayThanks({ commentId, replyId, toName, initialThanked = false, compact = false }: {
  commentId?: string
  replyId?: string
  toName: string
  initialThanked?: boolean
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [thanked, setThanked] = useState(initialThanked)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const act: React.CSSProperties = { background: 'none', border: 'none', padding: '0 2px', minHeight: compact ? 28 : 32, fontSize: 12.5, fontWeight: 700, color: '#B45309', cursor: 'pointer', fontFamily: 'var(--font-body)' }

  if (thanked) {
    return <span style={{ ...act, display: 'inline-flex', alignItems: 'center', color: '#047857', cursor: 'default' }}>🙏 Thanked</span>
  }

  async function send(text: string) {
    if (busy) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/thanks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, replyId, note: text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not send. Please try again.'); return }
      setThanked(true); setOpen(false)
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} style={act}>🙏 Say Thanks</button>
  }

  const chip: React.CSSProperties = { minHeight: 34, padding: '0 12px', borderRadius: 999, border: '1px solid #FCD34D', background: '#FFFBEB', color: '#78350F', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)', textAlign: 'left' }
  return (
    <div style={{ flexBasis: '100%', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 8, padding: 12, marginTop: 4, borderRadius: 12, background: '#FFFBEB', border: '1px solid #FDE68A' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#78350F' }}>Thank {toName}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {QUICK_NOTES.map(q => (
          <button key={q} type="button" disabled={busy} onClick={() => send(q)} style={{ ...chip, opacity: busy ? 0.6 : 1 }}>{q}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <label htmlFor={`thx-${commentId || replyId}`} style={{ position: 'absolute', left: -9999 }}>Your Note</label>
        <input id={`thx-${commentId || replyId}`} value={note} onChange={e => setNote(e.target.value)} maxLength={NOTE_MAX}
          placeholder="Or write your own"
          style={{ flex: 1, minWidth: 0, minHeight: 38, border: '1px solid #FCD34D', borderRadius: 10, padding: '0 10px', fontSize: 13.5, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }} />
        <button type="button" disabled={busy} onClick={() => send(note)}
          style={{ minHeight: 38, padding: '0 14px', borderRadius: 10, border: 'none', background: '#B45309', color: '#fff', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', opacity: busy ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
          Send
        </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: '#92400E' }}>
        <span>Your note shows on their profile with your name.</span>
        <button type="button" onClick={() => setOpen(false)} style={{ ...act, color: '#64748B', minHeight: 24 }}>Cancel</button>
      </div>
      {err && <div role="alert" style={{ fontSize: 12.5, color: '#991B1B' }}>{err}</div>}
    </div>
  )
}
