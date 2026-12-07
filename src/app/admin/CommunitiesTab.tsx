'use client'

// Admin "Communities" tab (dentist-run communities, 6 Dec 2026): every
// community, and any report its admin hasn't acted on within 48 hours.
// Hide takes a whole community down; Show brings it back.

import { useEffect, useState } from 'react'

type Community = {
  id: string; slug: string; name: string; kind: string; privacy: string; members: number; posts: number
  status: string; created_at: string; lastPostAt: string | null; founder: { name: string; slug: string } | null
}
type Overdue = { id: string; kind: 'post' | 'reply'; targetId: string; text: string; author: { name: string }; reasons: string[]; count: number; community: string; slug: string; oldestAt: string }

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }
const btn = (danger?: boolean): React.CSSProperties => ({ minHeight: 36, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid #CBD5E1', background: '#fff', color: danger ? '#B91C1C' : '#0F1923' })
const day = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : '—'

export default function CommunitiesTab() {
  const [rows, setRows] = useState<Community[]>([])
  const [overdue, setOverdue] = useState<Overdue[]>([])
  const [sqlRun, setSqlRun] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const [reload, setReload] = useState(0)

  useEffect(() => {
    let live = true
    fetch('/api/admin/communities')
      .then(async res => {
        const data = await res.json()
        if (!res.ok) throw new Error(data?.error || 'Could not load')
        if (!live) return
        setSqlRun(data.sql_run !== false)
        setRows(data.communities || [])
        setOverdue(data.overdue || [])
      })
      .catch(e => { if (live) setError((e as Error).message || 'Could not load') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [reload])

  async function post(key: string, body: unknown) {
    if (busy) return
    setBusy(key)
    try {
      const res = await fetch('/api/admin/communities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Could not save')
      setReload(n => n + 1)
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  if (loading) return <p style={{ color: '#64748B' }}>Loading communities…</p>
  if (!sqlRun) return <p style={{ color: '#92400E', fontWeight: 600 }}>Run communities/1-run-in-supabase.sql in Supabase first.</p>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <p style={{ color: '#B91C1C', fontWeight: 600 }}>{error}</p>}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Reports Waiting Over 48 Hours ({overdue.length})</h2>
        {overdue.length === 0 && <p style={{ margin: 0, color: '#64748B', fontSize: 14 }}>None. Community admins are handling their reports.</p>}
        {overdue.map(r => (
          <div key={r.id} style={card}>
            <div style={{ fontSize: 13, color: '#64748B' }}>{r.community} · {r.kind} · reported {day(r.oldestAt)} · {r.count} report{r.count === 1 ? '' : 's'}</div>
            <div style={{ fontSize: 14 }}>&ldquo;{r.text}&rdquo; by {r.author.name}</div>
            <div style={{ fontSize: 13, color: '#475569' }}>Reasons: {r.reasons.join(', ')}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" disabled={!!busy} onClick={() => post(r.targetId, { kind: r.kind, targetId: r.targetId, decision: 'remove' })} style={btn(true)}>Remove</button>
              <button type="button" disabled={!!busy} onClick={() => post(r.targetId, { kind: r.kind, targetId: r.targetId, decision: 'keep' })} style={btn()}>Keep</button>
            </div>
          </div>
        ))}
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>All Communities ({rows.length})</h2>
        {rows.length === 0 && <p style={{ margin: 0, color: '#64748B', fontSize: 14 }}>No communities yet.</p>}
        {rows.map(c => (
          <div key={c.id} style={{ ...card, opacity: c.status === 'hidden' ? 0.6 : 1 }}>
            <div style={{ fontWeight: 700 }}>{c.name} {c.status === 'hidden' && <span style={{ color: '#B91C1C', fontSize: 12 }}>(hidden)</span>}</div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              {c.kind} · {c.privacy} · {c.members} members · {c.posts} posts · started {day(c.created_at)} by {c.founder?.name || '—'} · last post {day(c.lastPostAt)}
            </div>
            <button type="button" disabled={!!busy} onClick={() => post(c.id, { communityId: c.id, action: c.status === 'hidden' ? 'unhide' : 'hide' })} style={{ ...btn(c.status !== 'hidden'), alignSelf: 'flex-start' }}>
              {c.status === 'hidden' ? 'Show Again' : 'Hide Community'}
            </button>
          </div>
        ))}
      </section>
    </div>
  )
}
