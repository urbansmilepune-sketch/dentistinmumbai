'use client'

// Admin "Student IDs" tab (12 Dec 2026): students waiting for their college
// ID check. Look at the card, check the name and college, then Approve (sets
// the verified-student flag) or Send Back with a reason the student sees.
// The college can be corrected on approval ("Same college as…"). Below: new
// colleges students added, to fix spelling or merge duplicates.

import { useCallback, useEffect, useState } from 'react'

type Row = {
  id: string; name: string; slug: string; email: string | null; phone: string | null
  course: string | null; year: number | null; gradYear: number | null
  college: string; collegeId: string | null; collegeName: string | null; collegeStatus: string | null
  status: string; submittedAt: string | null; verifiedAt: string | null; note: string | null
}
type College = { id: string; name: string; status: string; students?: number }

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }
const btn = (kind: 'ok' | 'plain' | 'no'): React.CSSProperties => ({
  minHeight: 38, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  border: kind === 'ok' ? '1px solid #1877F2' : '1px solid #CBD5E1', background: kind === 'ok' ? '#1877F2' : '#fff',
  color: kind === 'ok' ? '#fff' : kind === 'no' ? '#B91C1C' : '#0F172A',
})
const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

function CollegePicker({ onPick, placeholder }: { onPick: (c: College) => void; placeholder: string }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState<College[]>([])
  useEffect(() => {
    if (q.trim().length < 2) return
    const t = setTimeout(() => {
      fetch(`/api/admin/colleges?q=${encodeURIComponent(q)}`).then(r => r.json()).then(d => setList(d.colleges || [])).catch(() => {})
    }, 250)
    return () => clearTimeout(t)
  }, [q])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} style={{ minHeight: 38, fontSize: 14, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1' }} />
      {q.trim().length >= 2 && list.map(c => (
        <button key={c.id} type="button" onClick={() => { onPick(c); setQ(''); setList([]) }} style={{ ...btn('plain'), textAlign: 'left', justifyContent: 'flex-start' }}>
          {c.name}{c.status === 'confirmed' ? ' ✓' : ''}
        </button>
      ))}
    </div>
  )
}

export default function StudentIdsTab() {
  const [view, setView] = useState<'pending' | 'approved' | 'rejected'>('pending')
  const [rows, setRows] = useState<Row[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [colleges, setColleges] = useState<College[]>([])
  const [ready, setReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [moveTo, setMoveTo] = useState<Record<string, College>>({})
  const [shown, setShown] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/student-ids?view=${view}`)
      setError(null)
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not load.')
      setRows(d.rows || []); setCounts(d.counts || {}); setColleges(d.newColleges || []); setReady(d.ready !== false)
    } catch (e) { setError((e as Error).message) } finally { setLoading(false) }
  }, [view])
  useEffect(() => {
    let live = true
    fetch(`/api/admin/student-ids?view=${view}`).then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => {
      if (!live) return
      if (!ok) { setError(d.error || 'Could not load.'); return }
      setError(null); setRows(d.rows || []); setCounts(d.counts || {}); setColleges(d.newColleges || []); setReady(d.ready !== false)
    }).catch(e => { if (live) setError((e as Error).message) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [view])

  async function decide(id: string, action: 'approve' | 'reject' | 'revoke') {
    setBusy(id)
    try {
      const r = await fetch('/api/admin/student-ids', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action, note: action === 'reject' ? note : undefined, collegeId: moveTo[id]?.id }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Could not save.')
      setRejecting(null); setNote('')
      await load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  async function collegeAct(body: Record<string, unknown>) {
    setBusy(String(body.id))
    try {
      const r = await fetch('/api/admin/colleges', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Could not save.')
      await load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  if (!ready) return <div style={card}>Run <b>student-verification/1-run-in-supabase.sql</b> in Supabase to switch this on.</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Student IDs</h2>
        <p style={{ margin: 0, color: '#475569', fontSize: 14 }}>Check the name and college on the card match the profile. Approving makes them a verified student (contests, college ranking, Ask Anonymously).</p>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(['pending', 'approved', 'rejected'] as const).map(v => (
          <button key={v} type="button" onClick={() => { setLoading(true); setView(v) }} style={{ ...btn(view === v ? 'ok' : 'plain'), borderRadius: 999 }}>
            {v === 'pending' ? 'Waiting' : v === 'approved' ? 'Approved' : 'Sent Back'} · {counts[v] ?? 0}
          </button>
        ))}
      </div>
      {error && <div role="alert" style={{ color: '#B91C1C', fontWeight: 600 }}>{error}</div>}
      {loading ? <div style={card}>Loading…</div> : rows.length === 0 ? <div style={card}>Nobody here.</div> : rows.map(r => (
        <article key={r.id} style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <a href={`/professional/${r.slug}`} target="_blank" rel="noreferrer" style={{ fontWeight: 800, color: '#0F172A' }}>{r.name}</a>
              <div style={{ fontSize: 13, color: '#475569' }}>{[r.course, r.year ? `Year ${r.year}` : null, r.gradYear ? `Graduating ${r.gradYear}` : null].filter(Boolean).join(' · ')}</div>
              <div style={{ fontSize: 13, color: '#475569' }}>{[r.email, r.phone].filter(Boolean).join(' · ')}</div>
            </div>
            <div style={{ fontSize: 12, color: '#64748B' }}>Sent {fmt(r.submittedAt)}{r.verifiedAt ? ` · approved ${fmt(r.verifiedAt)}` : ''}</div>
          </div>
          <div style={{ fontSize: 14 }}>
            College typed: <b>{r.college || '—'}</b>
            {r.collegeName && r.collegeName !== r.college && <> · on the list as <b>{r.collegeName}</b></>}
            {r.collegeStatus === 'new' && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, background: '#FFF4EC', color: '#C2410C', borderRadius: 6, padding: '1px 6px' }}>New college</span>}
          </div>
          {shown[r.id] ? (
            <img src={`/api/admin/student-ids/image?id=${r.id}`} alt={`College ID card of ${r.name}`} style={{ maxWidth: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 10, border: '1px solid #E2E8F0', alignSelf: 'flex-start' }} />
          ) : (
            <button type="button" style={{ ...btn('plain'), alignSelf: 'flex-start' }} onClick={() => setShown(s => ({ ...s, [r.id]: true }))}>Show ID Card</button>
          )}
          {view === 'pending' && (
            <>
              <CollegePicker placeholder="Wrong college? Search the right one…" onPick={c => setMoveTo(m => ({ ...m, [r.id]: c }))} />
              {moveTo[r.id] && <div style={{ fontSize: 13 }}>Will approve under <b>{moveTo[r.id].name}</b></div>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" style={btn('ok')} disabled={busy === r.id} onClick={() => decide(r.id, 'approve')}>Approve</button>
                <button type="button" style={btn('no')} onClick={() => { setRejecting(r.id); setNote('') }}>Send Back</button>
              </div>
            </>
          )}
          {view === 'approved' && <button type="button" style={{ ...btn('no'), alignSelf: 'flex-start' }} disabled={busy === r.id} onClick={() => decide(r.id, 'revoke')}>Remove Verified</button>}
          {view === 'rejected' && r.note && <div style={{ fontSize: 13, color: '#991B1B' }}>Reason sent: {r.note}</div>}
          {rejecting === r.id && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={300} placeholder="e.g. The photo is blurry. Please upload a clear photo of the front of the card." style={{ fontSize: 14, padding: 8, borderRadius: 8, border: '1px solid #CBD5E1', fontFamily: 'inherit' }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" style={btn('no')} disabled={busy === r.id} onClick={() => decide(r.id, 'reject')}>Send Back to Student</button>
                <button type="button" style={btn('plain')} onClick={() => setRejecting(null)}>Cancel</button>
              </div>
            </div>
          )}
        </article>
      ))}

      <h3 style={{ margin: '10px 0 0', fontSize: 17 }}>New Colleges Added by Students · {colleges.length}</h3>
      <p style={{ margin: 0, color: '#475569', fontSize: 13 }}>Fix the spelling and confirm, or merge a duplicate into the right college (its students move across).</p>
      {colleges.map(c => <NewCollege key={c.id} c={c} busy={busy === c.id} onAct={collegeAct} />)}
    </div>
  )
}

function NewCollege({ c, busy, onAct }: { c: College; busy: boolean; onAct: (b: Record<string, unknown>) => void }) {
  const [name, setName] = useState(c.name)
  return (
    <div style={card}>
      <div style={{ fontSize: 13, color: '#64748B' }}>{c.students ?? 0} student{c.students === 1 ? '' : 's'}</div>
      <input value={name} onChange={e => setName(e.target.value)} style={{ minHeight: 38, fontSize: 14, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1' }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={btn('ok')} disabled={busy} onClick={() => onAct({ action: 'rename', id: c.id, name, confirm: true })}>Confirm</button>
      </div>
      <CollegePicker placeholder="Duplicate? Search the right college to merge into…" onPick={into => { if (into.id !== c.id) onAct({ action: 'merge', id: c.id, intoId: into.id }) }} />
    </div>
  )
}
