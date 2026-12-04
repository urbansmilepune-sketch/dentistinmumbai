'use client'

// Admin "Verify" tab (1 Dec 2026): dentists waiting for the verified badge.
// Check the registration number on the State Dental Council register (a
// Google search for "<state> state dental council register" finds it),
// then Verify, or "Can't verify" with a reason the dentist will see.

import { useCallback, useEffect, useState } from 'react'

type Row = Record<string, any>

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }
const btn = (kind: 'ok' | 'plain' | 'no'): React.CSSProperties => ({
  minHeight: 38, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  border: kind === 'ok' ? '1px solid #047857' : '1px solid #CBD5E1', background: kind === 'ok' ? '#047857' : '#fff',
  color: kind === 'ok' ? '#fff' : kind === 'no' ? '#B91C1C' : '#0F1923',
})
const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export default function VerifyTab() {
  const [rows, setRows] = useState<Row[]>([])
  const [counts, setCounts] = useState({ verified: 0, no_number: 0, sql_run: true })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await fetch('/api/admin/verify')
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not load')
      setRows(data.waiting || [])
      setCounts({ verified: data.verified || 0, no_number: data.no_number || 0, sql_run: data.sql_run !== false })
    } catch (e: any) { setError(e?.message || 'Could not load') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  async function act(id: string, action: 'verify' | 'reject', n?: string) {
    setBusy(id)
    try {
      const res = await fetch('/api/admin/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action, note: n }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { alertBox(data?.error || 'Failed'); return }
      setRows(r => r.filter(x => x.id !== id))
      if (action === 'verify') setCounts(c => ({ ...c, verified: c.verified + 1 }))
      setRejecting(null); setNote('')
    } finally { setBusy(null) }
  }
  function alertBox(msg: string) { setError(msg) }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 820 }}>
      <div>
        <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>Verify Dentists</h2>
        <p style={{ fontSize: 13.5, color: '#475569', margin: '4px 0 0' }}>
          {counts.verified} verified · {rows.length} waiting · {counts.no_number} with no registration number. Check each number on the State Dental Council register before verifying. Rows marked &quot;Listed&quot; are already on the city site but their number was never checked; patients only see &quot;Registration checked&quot; after you verify. &quot;Can&apos;t verify&quot; does not remove anyone from the site.
        </p>
        {!counts.sql_run && <p style={{ fontSize: 13, color: '#92400E', margin: '6px 0 0' }}>Verification SQL not run yet: state and request dates are hidden, and &quot;Can&apos;t verify&quot; is off.</p>}
      </div>
      {error && <p style={{ color: '#B91C1C', fontSize: 13.5, margin: 0 }}>{error}</p>}
      {loading ? <p>Loading…</p> : rows.length === 0 ? <p style={{ color: '#475569' }}>Nobody waiting.</p> : rows.map(d => (
        <div key={d.id} style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{d.name}{d.is_verified && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: '#095C99', background: '#D9EDFB', borderRadius: 999, padding: '2px 8px' }}>Listed</span>}</div>
              <div style={{ fontSize: 12.5, color: '#475569' }}>{[d.qualifications, d.clinic_name, d.city].filter(Boolean).join(' · ')}</div>
            </div>
            <div style={{ fontSize: 12, color: '#64748B', textAlign: 'right' }}>
              {d.verify_requested_at ? `Asked ${fmt(d.verify_requested_at)}` : `Joined ${fmt(d.created_at)}`}
            </div>
          </div>
          <div style={{ fontSize: 14 }}>
            Reg. no. <b>{d.mci_number}</b> · {d.council_state ? `${d.council_state} State Dental Council` : <span style={{ color: '#92400E' }}>state not given</span>}
          </div>
          {d.verify_note && <div style={{ fontSize: 12.5, color: '#B91C1C' }}>Last time: {d.verify_note}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button style={btn('ok')} disabled={busy === d.id} onClick={() => act(d.id, 'verify')}>✓ Verify</button>
            <button style={btn('no')} disabled={busy === d.id || !counts.sql_run} onClick={() => { setRejecting(rejecting === d.id ? null : d.id); setNote('') }}>Can&apos;t verify</button>
            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${d.council_state || ''} state dental council register ${d.mci_number}`)}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, fontWeight: 700, color: '#1D4ED8' }}>Find the Register ↗</a>
            {d.slug && <a href={`https://dentistinindia.in/professional/${d.slug}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: '#1D4ED8' }}>Profile ↗</a>}
          </div>
          {rejecting === d.id && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Reason the dentist will see, e.g. Number not found on the Maharashtra register"
                style={{ flex: '1 1 280px', minHeight: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 14, fontFamily: 'inherit' }} />
              <button style={btn('no')} disabled={busy === d.id} onClick={() => act(d.id, 'reject', note)}>Save</button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
