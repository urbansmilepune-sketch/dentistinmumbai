'use client'

// "Report this job" under a job (dentist jobs board, 4 Dec 2026).
import { useState } from 'react'

const REASONS = ['Asks dentists for money', 'Fake or misleading', 'Not a dental job', 'Something else']

export default function ReportJob({ jobId, signedIn }: { jobId: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(REASONS[0])
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  if (!signedIn) return null
  if (done) return <span style={{ fontSize: 13, color: '#475569' }}>{done}</span>
  if (!open) return <button type="button" onClick={() => setOpen(true)} style={{ background: 'none', border: 0, padding: 0, color: '#64748B', fontSize: 13, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', minHeight: 32 }}>Report this job</button>
  async function send() {
    setBusy(true)
    try {
      const res = await fetch(`/api/jobs/${jobId}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) })
      const data = await res.json().catch(() => ({}))
      setDone(res.ok ? 'Thanks. Our team will look at it within a day.' : data.error || 'Could not send the report.')
    } catch { setDone('Network error. Please try again.') } finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <label htmlFor="report-reason" style={{ fontSize: 13, color: '#475569' }}>Why?</label>
      <select id="report-reason" value={reason} onChange={e => setReason(e.target.value)} style={{ minHeight: 40, fontSize: 15, borderRadius: 8, border: '1px solid #CBD5E1', padding: '0 8px' }}>
        {REASONS.map(r => <option key={r}>{r}</option>)}
      </select>
      <button type="button" disabled={busy} onClick={send} style={{ minHeight: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #FCA5A5', background: '#FEE2E2', color: '#B91C1C', fontWeight: 700, cursor: 'pointer' }}>Report</button>
    </div>
  )
}
