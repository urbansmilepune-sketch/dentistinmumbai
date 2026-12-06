'use client'

// Remove one of my own milestones (posted by mistake). Asks once inline.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function RemoveMilestone({ id }: { id: string }) {
  const router = useRouter()
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const btn: React.CSSProperties = { minHeight: 44, padding: '0 10px', border: 'none', background: 'none', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)' }
  async function remove() {
    setBusy(true)
    const res = await fetch('/api/milestones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', id }) }).catch(() => null)
    setBusy(false)
    if (res?.ok) router.refresh()
  }
  if (!ask) return <button type="button" onClick={() => setAsk(true)} style={{ ...btn, color: '#64748B' }}>Remove</button>
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      <button type="button" onClick={remove} disabled={busy} style={{ ...btn, color: '#991B1B' }}>{busy ? 'Removing…' : 'Yes, Remove'}</button>
      <button type="button" onClick={() => setAsk(false)} style={{ ...btn, color: '#64748B' }}>Keep</button>
    </span>
  )
}
