'use client'

// One-tap Congratulate (or Wish, for a birthday) on a colleague's milestone
// (6 Dec 2026). Can't be taken back, like Say Thanks.

import { useState } from 'react'

export default function CongratsButton({ milestoneId, birthdayOf, initialDone = false, birthday = false }: {
  milestoneId: string | null
  birthdayOf?: string
  initialDone?: boolean
  birthday?: boolean
}) {
  const [done, setDone] = useState(initialDone)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const base: React.CSSProperties = { minHeight: 44, padding: '0 14px', borderRadius: 999, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', fontFamily: 'var(--font-body)', cursor: 'pointer' }

  if (done) return <span style={{ ...base, display: 'inline-flex', alignItems: 'center', cursor: 'default', color: '#047857', background: '#ECFDF5', border: '1px solid #A7F3D0' }}>{birthday ? 'Wished' : 'Congratulated'}</span>

  async function send() {
    if (busy) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/milestones/congrats', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(milestoneId ? { milestoneId } : { birthdayOf }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not send.'); return }
      setDone(true)
    } catch { setErr('Network error.') } finally { setBusy(false) }
  }
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
      <button type="button" onClick={send} disabled={busy}
        style={{ ...base, border: birthday ? 'none' : '1px solid #1877F2', background: birthday ? '#1877F2' : '#fff', color: birthday ? '#fff' : '#1877F2', opacity: busy ? 0.6 : 1 }}>
        {birthday ? 'Wish' : 'Congratulate'}
      </button>
      {err && <span role="alert" style={{ fontSize: 11.5, color: '#991B1B' }}>{err}</span>}
    </span>
  )
}
