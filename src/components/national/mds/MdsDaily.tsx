'use client'

// Daily MDS Question, the interactive part (12 Dec 2026, student-engagement
// mockup screens 2-3): answer once, see the explanation straight away,
// Report a Mistake, streak with this week's days, reminder hour, and the
// college ranking. Same data as the app (/api/mds).

import { useState } from 'react'
import Link from 'next/link'
import type { CollegeRank, DailyItem, DailyView } from '@/lib/mdsDaily'

const L = ['A', 'B', 'C', 'D']
const W = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }
const btn = (bg: string, fg = '#fff'): React.CSSProperties => ({ minHeight: 46, padding: '0 16px', borderRadius: 10, background: bg, color: fg, fontWeight: 800, fontSize: 15, border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' })
const hourLabel = (h: number) => `${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`

export default function MdsDaily({ initial, ranking, inviteUrl }: { initial: DailyView; ranking: { ready: boolean; rows: CollegeRank[] }; inviteUrl: string }) {
  const [v, setV] = useState(initial)
  const [hour, setHour] = useState<number | null>(initial.reminderHour)
  const [onHome, setOnHome] = useState(initial.sees)

  async function saveHour(h: number | null) {
    setHour(h)
    await fetch('/api/mds/prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reminderHour: h }) }).catch(() => null)
  }

  async function saveHome(show: boolean) {
    setOnHome(show)
    await fetch('/api/mds/prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ show }) }).catch(() => null)
  }

  const s = v.streak
  const mine = v.college ? ranking.rows.find(r => r.id === v.college!.id) : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section style={{ ...card, background: '#0F172A', color: '#fff', border: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div>
            <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1 }}>{s.current} day{s.current === 1 ? '' : 's'}</div>
            <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 4 }}>Streak · Best: {s.best} day{s.best === 1 ? '' : 's'}</div>
          </div>
          {s.accuracy !== null && <span style={{ background: '#EF8232', color: '#fff', fontSize: 12, fontWeight: 800, padding: '3px 10px', borderRadius: 999 }}>{s.accuracy}% Correct</span>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 5 }}>
          {s.week.map((on, i) => <div key={i} style={{ height: 30, borderRadius: 8, background: on ? '#EF8232' : 'rgba(255,255,255,.1)', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700 }}>{W[i]}</div>)}
        </div>
        <div style={{ fontSize: 13, color: '#94A3B8' }}>Missed a day? One free skip each week keeps the streak.{s.skipUsed ? ' You used this week’s skip.' : ''}</div>
      </section>

      {v.items.length === 0 ? (
        <section style={card}><p style={{ margin: 0, fontSize: 15, color: '#334155' }}>Today’s questions are on their way. Please check back later today.</p></section>
      ) : v.items.map(it => <QuestionCard key={it.question.id} it={it} onView={setV} />)}

      <section style={card}>
        <b style={{ fontSize: 15 }}>Daily Reminder</b>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 15 }}>
          Remind me at
          <select value={hour ?? ''} onChange={e => saveHour(e.target.value === '' ? null : Number(e.target.value))} style={{ minHeight: 44, fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', padding: '0 10px' }}>
            <option value="">Off</option>
            {Array.from({ length: 16 }, (_, i) => i + 6).map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select>
        </label>
        <span style={{ fontSize: 13, color: '#64748B' }}>One phone alert a day, only if you haven’t answered yet.</span>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 15, minHeight: 44 }}>
          <input type="checkbox" checked={onHome} onChange={e => saveHome(e.target.checked)} style={{ width: 20, height: 20 }} />
          Show the question on my home
        </label>
      </section>

      <section style={card}>
        <b style={{ fontSize: 15 }}>College Ranking This Week</b>
        <span style={{ fontSize: 13, color: '#64748B' }}>Ranked by how many of each college’s verified students answer daily, so small colleges can win. A college shows once it has 10 verified students.</span>
        {ranking.rows.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: '#334155' }}>No college has 10 verified students yet. Invite your classmates to start your college’s ranking.</p>
        ) : ranking.rows.slice(0, 10).map(r => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, background: v.college?.id === r.id ? '#EAF2FE' : 'transparent' }}>
            <b style={{ width: 26, color: '#64748B' }}>{r.rank}</b>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{r.name}</div>
              <div style={{ height: 7, background: '#EEF2F7', borderRadius: 99, marginTop: 4, overflow: 'hidden' }}><div style={{ width: `${Math.min(100, r.pct)}%`, height: '100%', background: '#1877F2' }} /></div>
            </div>
            <b>{r.pct}%</b>
          </div>
        ))}
        {mine && mine.rank > 10 && <div style={{ fontSize: 14 }}>Your college is <b>{mine.rank}th</b> at {mine.pct}%.</div>}
        {v.student && !v.verifiedStudent && <Link href="/verify?next=/mds" style={{ ...btn('#1877F2'), alignSelf: 'flex-start' }}>Verify Your College ID to Count</Link>}
        <a href={`https://wa.me/?text=${encodeURIComponent(`I answer 2 MDS questions a day on dentistIN. Join so our college climbs the ranking: ${inviteUrl}`)}`} target="_blank" rel="noopener noreferrer" style={{ ...btn('#EF8232'), alignSelf: 'flex-start', textDecoration: 'none' }}>Invite Classmates on WhatsApp</a>
      </section>
    </div>
  )
}

function QuestionCard({ it, onView }: { it: DailyItem; onView: (v: DailyView) => void }) {
  const q = it.question
  const a = it.answered
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)
  const [note, setNote] = useState('')
  const [reported, setReported] = useState(false)
  async function answer(choice: number) {
    if (a || busy) return
    setBusy(true); setErr(null)
    try {
      const r = await fetch('/api/mds/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId: q.id, choice }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok || !d.ok) { setErr(d.error || 'Could not save. Please try again.'); return }
      onView(d.view)
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }
  async function report() {
    const r = await fetch('/api/mds/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId: q.id, note }) }).catch(() => null)
    if (r?.ok) { setReported(true); setReporting(false) }
  }
  return (
    <section style={card}>
      <div style={{ fontSize: 13, color: it.kind === 'weekly' ? '#EF8232' : '#64748B', fontWeight: it.kind === 'weekly' ? 800 : 400 }}>{it.kind === 'weekly' ? `Weekly Case ${q.number}${it.title ? `: ${it.title}` : ''} · ${q.subjectLabel}` : `${q.subjectLabel} · Question ${q.number}`}</div>
      <h2 style={{ margin: 0, fontSize: 18, lineHeight: 1.4, color: '#0F172A' }}>{q.text}</h2>
      {q.options.map((o, i) => {
        const isRight = !!a && i === a.correct
        const isMineWrong = !!a && i === a.choice && !a.right
        return (
          <button key={i} type="button" disabled={!!a || busy} onClick={() => answer(i)} aria-label={`Option ${L[i]}: ${o}`}
            style={{ display: 'flex', gap: 10, alignItems: 'center', textAlign: 'left', minHeight: 48, padding: '10px 12px', borderRadius: 11, fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-body)', cursor: a ? 'default' : 'pointer', color: '#0F172A',
              border: `1.5px solid ${isRight ? '#1877F2' : isMineWrong ? '#EF8232' : '#E2E8F0'}`, background: isRight ? '#EAF2FE' : isMineWrong ? '#FFF4EC' : '#fff' }}>
            <span style={{ width: 26, height: 26, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, flex: 'none', background: isRight ? '#1877F2' : isMineWrong ? '#EF8232' : '#F1F5F9', color: isRight || isMineWrong ? '#fff' : '#0F172A' }}>{L[i]}</span>
            <span style={{ flex: 1 }}>{o}</span>
            {isRight && <span style={{ fontSize: 12, color: '#1877F2' }}>Correct</span>}
            {isMineWrong && <span style={{ fontSize: 12, color: '#EF8232' }}>Your answer</span>}
          </button>
        )
      })}
      {err && <div role="alert" style={{ color: '#B91C1C', fontWeight: 600, fontSize: 14 }}>{err}</div>}
      {a ? (
        <>
          <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <b style={{ fontSize: 15 }}>{a.right ? 'Right!' : `The answer is ${L[a.correct]}`}</b>
            <p style={{ margin: 0, fontSize: 14.5, color: '#334155', whiteSpace: 'pre-wrap' }}>{a.explanation}</p>
            {a.reference && <div style={{ fontSize: 13, color: '#64748B' }}>Reference: {a.reference}</div>}
            {q.byDentistin ? <div style={{ fontSize: 13, color: '#64748B' }}>Prepared by dentistIN</div> : q.checkedBy.length > 0 && <div style={{ fontSize: 13, color: '#64748B' }}>Checked by {q.checkedBy.join(' and ')}</div>}
          </div>
          <div style={{ fontSize: 14, color: '#475569', textAlign: 'center' }}>{a.pctRight}% of {a.answers.toLocaleString('en-IN')} got this right</div>
          {reported ? <div style={{ fontSize: 14, color: '#1877F2', fontWeight: 700 }}>Thanks. Our team will check it today.</div>
            : reporting ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={500} placeholder="What looks wrong? (optional)" style={{ fontSize: 16, padding: 10, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)' }} />
                <div style={{ display: 'flex', gap: 8 }}><button type="button" style={btn('#EF8232')} onClick={report}>Send Report</button><button type="button" style={btn('#EAF2FE', '#1877F2')} onClick={() => setReporting(false)}>Cancel</button></div>
              </div>
            ) : <button type="button" style={{ ...btn('#EAF2FE', '#1877F2'), alignSelf: 'flex-start' }} onClick={() => setReporting(true)}>Report a Mistake</button>}
        </>
      ) : <div style={{ fontSize: 13, color: '#64748B' }}>Tap an answer. You get one try.</div>}
    </section>
  )
}
