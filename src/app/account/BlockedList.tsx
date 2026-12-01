'use client'

import { useState } from 'react'

type Row = { id: string; name: string; city: string | null }

export default function BlockedList({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState<Row[]>(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')

  async function unblock(id: string) {
    setBusy(id); setErr('')
    const res = await fetch('/api/dentist-blocks', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentistId: id }) }).catch(() => null)
    setBusy(null)
    if (!res?.ok) { setErr('Could not unblock. Please try again.'); return }
    setRows(r => r.filter(x => x.id !== id))
  }

  if (!rows.length) return <p style={{ margin: 0, fontSize: 14, color: '#64748B' }}>You haven&apos;t blocked anyone.</p>
  return (
    <div>
      {rows.map(r => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid #F1F5F9' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5, color: '#0F1923' }}>{r.name}</div>
            {r.city && <div style={{ fontSize: 12.5, color: '#64748B' }}>{r.city}</div>}
          </div>
          <button type="button" onClick={() => unblock(r.id)} disabled={busy === r.id}
            style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy === r.id ? 0.6 : 1 }}>
            Unblock
          </button>
        </div>
      ))}
      {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B', marginTop: 6 }}>{err}</div>}
    </div>
  )
}
