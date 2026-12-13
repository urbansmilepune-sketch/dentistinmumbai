'use client'

// Admin "MDS Questions" tab (12 Dec 2026, Daily MDS Question).
// The question bank: write or paste a question, mark the right option, add
// the explanation and the names of the 2 MDS dentists who checked it. Only
// questions with 2 checkers go into the queue; one goes live each day (IST)
// in the order they were checked. Reports from students show under each
// question: fix it (edit) or dismiss.

import { useEffect, useState } from 'react'
import type { AdminQuestion } from '@/lib/mdsDaily'

type View = 'queue' | 'draft' | 'past' | 'retired'
type Subject = { slug: string; label: string }
type Draft = { id?: string; kind: 'daily' | 'weekly'; title: string; subject: string; question: string; options: string[]; correct: number; explanation: string; reference: string; checkedBy: string[] }

const blank = (): Draft => ({ kind: 'daily', title: '', subject: '', question: '', options: ['', '', '', ''], correct: -1, explanation: '', reference: '', checkedBy: ['', ''] })
const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }
const input: React.CSSProperties = { minHeight: 38, fontSize: 14, padding: '6px 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box' }
const btn = (kind: 'ok' | 'plain' | 'no'): React.CSSProperties => ({
  minHeight: 38, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  border: kind === 'ok' ? '1px solid #1877F2' : '1px solid #CBD5E1', background: kind === 'ok' ? '#1877F2' : '#fff',
  color: kind === 'ok' ? '#fff' : kind === 'no' ? '#B91C1C' : '#0F172A',
})
const L = ['A', 'B', 'C', 'D']
const fmt = (d: string | null) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null

export default function MdsTab() {
  const [view, setView] = useState<View>('queue')
  const [rows, setRows] = useState<AdminQuestion[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [ready, setReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Draft | null>(null)
  const [tick, setTick] = useState(0)
  const [today, setToday] = useState('')

  useEffect(() => {
    let live = true
    fetch(`/api/admin/mds?view=${view}`).then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => {
      if (!live) return
      if (!ok) { setError(d.error || 'Could not load.'); return }
      setError(null); setRows(d.rows || []); setCounts(d.counts || {}); setSubjects(d.subjects || []); setToday(d.today || ''); setReady(d.ready !== false)
    }).catch(e => { if (live) setError((e as Error).message) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [view, tick])
  const reload = () => { setLoading(true); setTick(t => t + 1) }

  async function post(body: Record<string, unknown>) {
    setBusy(true)
    try {
      const r = await fetch('/api/admin/mds', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Could not save.')
      setError(null)
      return true
    } catch (e) { setError((e as Error).message); return false } finally { setBusy(false) }
  }

  async function save() {
    if (!edit) return
    if (await post({ ...edit })) { setEdit(null); reload() }
  }
  async function act(id: string, action: string, reportId?: string) {
    if (await post({ id, action, reportId })) reload()
  }

  if (!ready) return <div style={card}>Run <b>mds-daily/1-run-in-supabase.sql</b> in Supabase to switch this on.</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>MDS Questions</h2>
        <p style={{ margin: 0, color: '#475569', fontSize: 14 }}>
          2 questions go live each day (India time) and one Weekly Case each Monday, in queue order. Questions Prepared by dentistIN go live as they are; ones you add here need the names of 2 MDS dentists who checked them.
          {counts.launched ? ' Launched.' : ` Starts by itself when the app has 100 students (now ${counts.students ?? 0}).`}
          Write our own questions: never copy past exam papers word for word.
        </p>
        <p style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 700, color: (counts.ready ?? 0) < 14 ? '#B91C1C' : '#0F172A' }}>
          {(counts.ready ?? 0) - (counts.readyWeekly ?? 0)} daily questions waiting ({Math.floor(((counts.ready ?? 0) - (counts.readyWeekly ?? 0)) / 2)} days) · {counts.readyWeekly ?? 0} Weekly Cases · {counts.draft ?? 0} drafts · {counts.openReports ?? 0} open reports
        </p>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(['queue', 'draft', 'past', 'retired'] as const).map(v => (
          <button key={v} type="button" onClick={() => { if (v !== view) { setLoading(true); setView(v) } }} style={{ ...btn(view === v ? 'ok' : 'plain'), borderRadius: 999 }}>
            {v === 'queue' ? 'Coming Up' : v === 'draft' ? 'Drafts' : v === 'past' ? 'Already Ran' : 'Retired'}
          </button>
        ))}
        <button type="button" onClick={() => setEdit(blank())} style={{ ...btn('ok'), marginLeft: 'auto' }}>+ New Question</button>
      </div>

      {error && <div role="alert" style={{ color: '#B91C1C', fontWeight: 600 }}>{error}</div>}

      {edit && (
        <div style={{ ...card, borderColor: '#1877F2' }}>
          <b>{edit.id ? 'Edit Question' : 'New Question'}</b>
          {edit.id && <span style={{ fontSize: 13, color: '#475569' }}>If you change the right answer of a question that already ran, everyone&rsquo;s answers are re-marked.</span>}
          <select value={edit.kind} onChange={e => setEdit({ ...edit, kind: e.target.value === 'weekly' ? 'weekly' : 'daily' })} style={input}>
            <option value="daily">Daily Question</option>
            <option value="weekly">Weekly Case</option>
          </select>
          {edit.kind === 'weekly' && <input value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} placeholder="Case title, e.g. The Swollen Cheek" style={input} />}
          <select value={edit.subject} onChange={e => setEdit({ ...edit, subject: e.target.value })} style={input}>
            <option value="">Subject…</option>
            {subjects.map(s => <option key={s.slug} value={s.slug}>{s.label}</option>)}
          </select>
          <textarea value={edit.question} onChange={e => setEdit({ ...edit, question: e.target.value })} placeholder="Question" rows={3} style={input} />
          {edit.options.map((o, i) => (
            <label key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="radio" name="correct" checked={edit.correct === i} onChange={() => setEdit({ ...edit, correct: i })} aria-label={`Option ${L[i]} is right`} />
              <span style={{ fontWeight: 700, width: 16 }}>{L[i]}</span>
              <input value={o} onChange={e => { const options = [...edit.options]; options[i] = e.target.value; setEdit({ ...edit, options }) }} placeholder={`Option ${L[i]}`} style={input} />
            </label>
          ))}
          <span style={{ fontSize: 12, color: '#475569' }}>Tick the circle next to the right option.</span>
          <textarea value={edit.explanation} onChange={e => setEdit({ ...edit, explanation: e.target.value })} placeholder="Explanation (why the right answer is right)" rows={4} style={input} />
          <input value={edit.reference} onChange={e => setEdit({ ...edit, reference: e.target.value })} placeholder="Reference (textbook, edition, page) — optional" style={input} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {edit.checkedBy.map((c, i) => (
              <input key={i} value={c} onChange={e => { const checkedBy = [...edit.checkedBy]; checkedBy[i] = e.target.value; setEdit({ ...edit, checkedBy }) }} placeholder={`Checked by (MDS dentist ${i + 1})`} style={input} />
            ))}
          </div>
          <span style={{ fontSize: 12, color: '#475569' }}>With both names it joins the queue. Without them it stays a draft.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy} onClick={save} style={btn('ok')}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setEdit(null)} style={btn('plain')}>Cancel</button>
          </div>
        </div>
      )}

      {loading ? <div style={card}>Loading…</div> : rows.length === 0 ? <div style={card}>Nothing here yet.</div> : rows.map(q => {
        const open = q.reports.filter(r => r.status === 'open')
        return (
          <article key={q.id} style={{ ...card, borderColor: open.length ? '#EF8232' : '#E2E8F0' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#475569' }}>
              <b style={{ color: '#EF8232' }}>{q.kind === 'weekly' ? `Weekly Case${q.title ? `: ${q.title}` : ''}` : 'Daily'}</b>
              <b style={{ color: '#0F172A' }}>{subjects.find(s => s.slug === q.subject)?.label || q.subject}</b>
              {q.live_on ? <span>{q.live_on === today ? 'Live today' : `Live ${fmt(q.live_on)}`}</span> : q.status === 'checked' ? <span>Not scheduled yet</span> : null}
              {q.answers > 0 && <span>{q.answers} answered · {q.pctRight}% right</span>}
              <span>{q.source === 'dentistin' ? 'Prepared by dentistIN' : `Checked by: ${q.checked_by.filter(Boolean).join(', ') || 'nobody yet'}`}</span>
            </div>
            <div style={{ fontWeight: 700 }}>{q.question}</div>
            <ol type="A" style={{ margin: 0, paddingLeft: 22, fontSize: 14 }}>
              {q.options.map((o, i) => <li key={i} style={{ fontWeight: i === q.correct ? 800 : 400, color: i === q.correct ? '#1877F2' : undefined }}>{o}{i === q.correct ? ' ✓' : ''}</li>)}
            </ol>
            <div style={{ fontSize: 13, color: '#334155' }}>{q.explanation}</div>
            {q.reference && <div style={{ fontSize: 12, color: '#475569' }}>Reference: {q.reference}</div>}
            {open.map(r => (
              <div key={r.id} style={{ background: '#FFF7ED', borderRadius: 8, padding: 8, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span><b>Reported mistake:</b> {r.note || '(no note)'}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" disabled={busy} onClick={() => act(q.id, 'report-fixed', r.id)} style={btn('plain')}>Fixed</button>
                  <button type="button" disabled={busy} onClick={() => act(q.id, 'report-dismissed', r.id)} style={btn('plain')}>Not a Mistake</button>
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setEdit({ id: q.id, kind: q.kind === 'weekly' ? 'weekly' : 'daily', title: q.title || '', subject: q.subject, question: q.question, options: [...q.options], correct: q.correct, explanation: q.explanation, reference: q.reference || '', checkedBy: [q.checked_by[0] || '', q.checked_by[1] || ''] })} style={btn('plain')}>Edit</button>
              {q.status !== 'retired' && !(q.live_on && view === 'past') && <button type="button" disabled={busy} onClick={() => act(q.id, 'retire')} style={btn('no')}>Retire</button>}
              {q.status === 'retired' && <button type="button" disabled={busy} onClick={() => act(q.id, 'restore')} style={btn('plain')}>Restore</button>}
            </div>
          </article>
        )
      })}
    </div>
  )
}
