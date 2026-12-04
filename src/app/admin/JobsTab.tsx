'use client'

// Admin "Jobs" tab (dentist jobs board, 4 Dec 2026): open and paused jobs,
// reported ones first. Three reports pause a job automatically; Remove takes
// it down for good.

import { useEffect, useState } from 'react'

type Row = {
  id: string; slug: string; title: string; pay: string; status: string; created_at: string; place: string; clinic: string | null
  poster: { name: string; slug: string } | null; applicants: number; reports: string[]
}

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }
const btn: React.CSSProperties = { minHeight: 36, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid #CBD5E1', background: '#fff', color: '#B91C1C', alignSelf: 'flex-start' }

export default function JobsTab() {
  const [rows, setRows] = useState<Row[]>([])
  const [sqlRun, setSqlRun] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch('/api/admin/jobs')
      .then(async res => {
        const data = await res.json()
        if (!res.ok) throw new Error(data?.error || 'Could not load')
        if (!live) return
        setSqlRun(data.sql_run !== false)
        setRows(data.jobs || [])
      })
      .catch(e => { if (live) setError((e as Error).message || 'Could not load') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])

  async function remove(id: string) {
    if (busy) return
    setBusy(id)
    try {
      const res = await fetch('/api/admin/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId: id }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Could not remove')
      setRows(r => r.filter(x => x.id !== id))
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 820 }}>
      <h2 style={{ margin: 0, fontSize: 20 }}>Jobs</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>Open and paused jobs on dentistinindia.in/jobs. Reported jobs come first; three reports pause a job until you look.</p>
      {!sqlRun && <div style={{ ...card, background: '#FEF3C7' }}>Run job-posts/1-run-in-supabase.sql in Supabase first.</div>}
      {error && <div style={{ ...card, background: '#FEE2E2', color: '#991B1B' }}>{error}</div>}
      {loading ? <div style={card}>Loading…</div> : rows.length === 0 ? <div style={card}>No open jobs yet.</div> : rows.map(r => (
        <div key={r.id} style={{ ...card, borderColor: r.reports.length ? '#FCA5A5' : '#E2E8F0' }}>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <a href={`https://dentistinindia.in/jobs/${r.slug}`} target="_blank" rel="noreferrer" style={{ fontWeight: 800, color: '#0F1923' }}>{r.title}</a>
            <span style={{ fontSize: 12, fontWeight: 700, color: r.status === 'open' ? '#166534' : '#92400E' }}>{r.status === 'open' ? 'Open' : 'Paused'}</span>
          </div>
          <div style={{ fontSize: 14, color: '#334155' }}>{[r.clinic, r.place].filter(Boolean).join(' · ')} · {r.pay}</div>
          <div style={{ fontSize: 13, color: '#64748B' }}>
            {r.poster ? <>Posted by <a href={`https://dentistinindia.in/professional/${r.poster.slug}`} target="_blank" rel="noreferrer">{r.poster.name}</a> · </> : null}
            {new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {r.applicants} applicant{r.applicants === 1 ? '' : 's'}
          </div>
          {r.reports.length > 0 && <div style={{ fontSize: 13, color: '#B91C1C', fontWeight: 600 }}>Reported {r.reports.length}×: {r.reports.join(', ')}</div>}
          <button type="button" style={btn} disabled={busy === r.id} onClick={() => remove(r.id)}>{busy === r.id ? 'Removing…' : 'Remove Job'}</button>
        </div>
      ))}
    </div>
  )
}
