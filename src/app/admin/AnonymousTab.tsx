'use client'

// Admin "Anonymous Questions" tab (Ask Anonymously, 12 Dec 2026): every new
// question waits here for the team's check, with who asked (only admins see
// it) and an AI pre-check note. Approve puts it live; Send Back returns it to
// the asker with a note. Below: reported questions and answers (3 reports
// hide them until you decide).

import { useEffect, useState } from 'react'

type Q = { id: string; body: string; at: string; topicLabel: string; status: string; aiNote: string | null; reviewNote: string | null; asker: { name: string; slug: string | null; kind: string }; reports: string[]; replies: number }
type A = { id: string; body: string; at: string; question: string; author: { name: string; slug: string | null }; reports: string[]; status: string }

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }
const btn = (kind?: 'go' | 'no'): React.CSSProperties => ({ minHeight: 40, padding: '0 14px', borderRadius: 8, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: kind === 'go' ? 'none' : '1px solid #CBD5E1', background: kind === 'go' ? '#1877F2' : '#fff', color: kind === 'go' ? '#fff' : kind === 'no' ? '#B91C1C' : '#0F172A' })
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const SEND_BACK = ['Please remove the name of the college.', 'Please remove the name of the clinic or person.', 'Please remove patient details.', 'Please add a little more detail so colleagues can help.']

export default function AnonymousTab() {
  const [pending, setPending] = useState<Q[]>([])
  const [reported, setReported] = useState<Q[]>([])
  const [answers, setAnswers] = useState<A[]>([])
  const [live, setLive] = useState(0)
  const [sqlRun, setSqlRun] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [backFor, setBackFor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let on = true
    fetch('/api/admin/anonymous')
      .then(async res => {
        const d = await res.json()
        if (!res.ok) throw new Error(d?.error || 'Could not load')
        if (!on) return
        setSqlRun(d.sql_run !== false); setPending(d.pending || []); setReported(d.reported || []); setAnswers(d.answers || []); setLive(d.liveCount || 0)
      })
      .catch(e => { if (on) setError((e as Error).message || 'Could not load') })
      .finally(() => { if (on) setLoading(false) })
    return () => { on = false }
  }, [reload])

  async function act(key: string, body: unknown) {
    if (busy) return
    setBusy(key); setError(null)
    try {
      const res = await fetch('/api/admin/anonymous', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d?.error || 'Could not save')
      setBackFor(null); setNote(''); setReload(n => n + 1)
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  if (loading) return <p style={{ color: '#64748B' }}>Loading questions…</p>
  if (!sqlRun) return <p style={{ color: '#92400E', fontWeight: 600 }}>Run ask-anonymously/1-run-in-supabase.sql in Supabase first.</p>

  const asker = (q: Q) => (
    <div style={{ fontSize: 13, color: '#64748B' }}>
      Asked by {q.asker.slug ? <a href={`https://dentistinindia.in/professional/${q.asker.slug}`} target="_blank" rel="noreferrer" style={{ color: '#1877F2' }}>{q.asker.name}</a> : q.asker.name} ({q.asker.kind}) · {q.topicLabel} · {when(q.at)} · only admins see the name
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {error && <p style={{ color: '#B91C1C', fontWeight: 600 }}>{error}</p>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {[['Waiting Check', pending.length], ['Reported', reported.length + answers.length], ['Live Questions', live]].map(([l, n]) => (
          <div key={l as string} style={{ ...card, minWidth: 140 }}><span style={{ fontSize: 28, fontWeight: 800, color: '#1877F2' }}>{n}</span><span style={{ fontSize: 13, color: '#475569' }}>{l}</span></div>
        ))}
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Waiting For Your Check ({pending.length})</h2>
        {pending.length === 0 && <p style={{ margin: 0, color: '#64748B', fontSize: 14 }}>Nothing waiting.</p>}
        {pending.map(q => (
          <div key={q.id} style={card}>
            {asker(q)}
            <div style={{ fontSize: 15, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{q.body}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: !q.aiNote ? '#64748B' : q.aiNote === 'OK' ? '#15803D' : '#B91C1C' }}>
              AI check: {!q.aiNote ? 'running…' : q.aiNote === 'OK' ? 'no names, no patient details' : q.aiNote}
            </div>
            {backFor === q.id ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{SEND_BACK.map(s => <button key={s} type="button" style={{ ...btn(), minHeight: 32, fontWeight: 500, fontSize: 12.5 }} onClick={() => setNote(s)}>{s}</button>)}</div>
                <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={300} aria-label="Note to the asker" placeholder="What should they change? They see this note." style={{ border: '1px solid #CBD5E1', borderRadius: 8, padding: 8, fontSize: 14, fontFamily: 'inherit', minHeight: 60 }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" disabled={!!busy || note.trim().length < 5} style={btn('no')} onClick={() => act(q.id, { postId: q.id, action: 'send_back', note })}>Send Back</button>
                  <button type="button" style={btn()} onClick={() => setBackFor(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" disabled={!!busy} style={btn('go')} onClick={() => act(q.id, { postId: q.id, action: 'approve' })}>Approve</button>
                <button type="button" disabled={!!busy} style={btn('no')} onClick={() => { setBackFor(q.id); setNote('') }}>Send Back</button>
                <button type="button" disabled={!!busy} style={btn()} onClick={() => act(q.id, { postId: q.id, action: 'remove' })}>Remove</button>
              </div>
            )}
          </div>
        ))}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Reported Questions ({reported.length})</h2>
        {reported.length === 0 && <p style={{ margin: 0, color: '#64748B', fontSize: 14 }}>None.</p>}
        {reported.map(q => (
          <div key={q.id} style={card}>
            {asker(q)}
            <div style={{ fontSize: 15, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{q.body}</div>
            <div style={{ fontSize: 13, color: '#475569' }}>{q.reports.length} report{q.reports.length === 1 ? '' : 's'}: {q.reports.join(', ')} · now {q.status === 'hidden' ? 'hidden' : q.status}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={!!busy} style={btn('no')} onClick={() => act(q.id, { postId: q.id, action: 'remove' })}>Remove</button>
              <button type="button" disabled={!!busy} style={btn()} onClick={() => act(q.id, { postId: q.id, action: 'restore' })}>Keep</button>
            </div>
          </div>
        ))}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Reported Answers ({answers.length})</h2>
        {answers.length === 0 && <p style={{ margin: 0, color: '#64748B', fontSize: 14 }}>None.</p>}
        {answers.map(a => (
          <div key={a.id} style={card}>
            <div style={{ fontSize: 13, color: '#64748B' }}>By {a.author.name} · {when(a.at)} · on &ldquo;{a.question.slice(0, 80)}&rdquo;</div>
            <div style={{ fontSize: 15, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.body}</div>
            <div style={{ fontSize: 13, color: '#475569' }}>{a.reports.length} report{a.reports.length === 1 ? '' : 's'}: {a.reports.join(', ')} · now {a.status}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={!!busy} style={btn('no')} onClick={() => act(a.id, { replyId: a.id, action: 'remove' })}>Remove</button>
              <button type="button" disabled={!!busy} style={btn()} onClick={() => act(a.id, { replyId: a.id, action: 'restore' })}>Keep</button>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
