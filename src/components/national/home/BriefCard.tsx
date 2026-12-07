'use client'

// "Your 2-Minute Brief" (6 Dec 2026, features dentists will love). One case,
// one tip and one question, then done for the day. Ticks are saved in this
// browser per day (no table needed); when all three are ticked the card
// folds to "Done for today" and logs one brief_done event for the habit
// numbers. Data comes from src/lib/dailyBrief.ts.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import SayThanks from '@/components/national/SayThanks'
import type { DailyBrief } from '@/lib/dailyBrief'

type Key = 'case' | 'tip' | 'question'

export default function BriefCard({ brief, dentistId, full = false }: { brief: DailyBrief; dentistId: string; full?: boolean }) {
  const storeKey = `din-brief:${brief.date}`
  const keys: Key[] = (['case', 'tip', 'question'] as Key[]).filter(k => k === 'tip' || (k === 'case' ? !!brief.caseItem : !!brief.question))
  const [done, setDone] = useState<Set<Key>>(new Set())
  const [ready, setReady] = useState(false)
  const [showAll, setShowAll] = useState(full)
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [answered, setAnswered] = useState(false)

  // Read today's ticks after the first paint (the server can't see them).
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storeKey)
        if (raw) setDone(new Set(JSON.parse(raw) as Key[]))
      } catch { /* private mode */ }
      setReady(true)
    }, 0)
    return () => clearTimeout(t)
  }, [storeKey])

  function tick(k: Key) {
    setDone(prev => {
      if (prev.has(k)) return prev
      const next = new Set(prev); next.add(k)
      try { localStorage.setItem(storeKey, JSON.stringify(Array.from(next))) } catch { /* ignore */ }
      if (keys.every(x => next.has(x))) {
        fetch('/api/analytics/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentist_id: dentistId, event_type: 'brief_done' }) }).catch(() => {})
      }
      return next
    })
  }

  async function sendAnswer() {
    if (!brief.question || busy || answer.trim().length < 2) return
    setBusy(true); setErr('')
    try {
      const res = await fetch(`/api/network-posts/${brief.question.id}/replies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: answer }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not send. Please try again.'); return }
      setAnswered(true); setAnswer(''); tick('question')
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  const allDone = ready && keys.every(k => done.has(k))
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderTop: '3px solid #F59E0B', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }
  const label: React.CSSProperties = { fontSize: 11.5, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', color: '#B45309' }
  const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 38, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 13.5, textDecoration: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }
  const check = (k: Key) => (
    <span aria-hidden="true" style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800,
      background: done.has(k) ? '#16A34A' : '#fff', color: done.has(k) ? '#fff' : '#94A3B8', border: done.has(k) ? '2px solid #16A34A' : '2px solid #CBD5E1' }}>✓</span>
  )
  const row: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'flex-start', paddingTop: 12, borderTop: '1px solid #F1F5F9' }

  const header = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <div style={{ minWidth: 0 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F1923' }}>☀️ Your 2-Minute Brief</h2>
        <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>{brief.dateLabel}</p>
      </div>
      <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: allDone ? '#DCFCE7' : '#FEF3C7', color: allDone ? '#166534' : '#78350F', whiteSpace: 'nowrap' }}>
        {ready ? `${keys.filter(k => done.has(k)).length} of ${keys.length} Done` : `${keys.length} Things`}
      </span>
    </div>
  )

  if (allDone && !showAll) {
    return (
      <section style={card}>
        {header}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, color: '#166534', fontWeight: 700 }}>✓ Done for today. See you tomorrow morning.</span>
          <button type="button" onClick={() => setShowAll(true)} style={{ ...btn, minHeight: 32, border: 'none', color: '#1D4ED8', padding: 0 }}>Show Again</button>
        </div>
      </section>
    )
  }

  return (
    <section style={card}>
      {header}

      {brief.caseItem && (
        <div style={row}>
          {check('case')}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={label}>Case of the Day{brief.caseItem.specialtyLabel ? ` · ${brief.caseItem.specialtyLabel}` : ''}</span>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#0F1923' }}>{brief.caseItem.title}</span>
            {brief.caseItem.summary && <span style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>{brief.caseItem.summary}</span>}
            <span style={{ fontSize: 12.5, color: '#64748B' }}>
              {brief.caseItem.author}
              {brief.caseItem.replies ? ` · ${brief.caseItem.replies} repl${brief.caseItem.replies === 1 ? 'y' : 'ies'}` : ''}
              {brief.caseItem.likes ? ` · ${brief.caseItem.likes} like${brief.caseItem.likes === 1 ? '' : 's'}` : ''}
            </span>
            <div><Link href={brief.caseItem.href} onClick={() => tick('case')} style={{ ...btn, marginTop: 4 }}>Read the Case</Link></div>
          </div>
        </div>
      )}

      <div style={row}>
        {check('tip')}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={label}>{brief.tip.by ? 'Tip from a Colleague' : 'Practice Tip'}</span>
          <span style={{ fontSize: 14, color: '#1E293B', lineHeight: 1.6 }}>&ldquo;{brief.tip.text}&rdquo;</span>
          {brief.tip.by && (
            <span style={{ fontSize: 12.5, color: '#64748B' }}>
              <Link href={`/professional/${brief.tip.by.slug}`} style={{ color: '#0F1923', fontWeight: 700, textDecoration: 'none' }}>{brief.tip.by.name}</Link>
              {brief.tip.thanks ? ` · ${brief.tip.thanks} colleague${brief.tip.thanks === 1 ? '' : 's'} found this helpful` : ''}
            </span>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
            <button type="button" onClick={() => tick('tip')} style={btn}>{done.has('tip') ? 'Read ✓' : 'Got It'}</button>
            {brief.tip.href && <Link href={brief.tip.href} onClick={() => tick('tip')} style={{ ...btn, border: 'none', color: '#1D4ED8', padding: '0 4px' }}>See the Case</Link>}
            {brief.tip.commentId && brief.tip.by && <SayThanks commentId={brief.tip.commentId} toName={brief.tip.by.name} />}
          </div>
        </div>
      </div>

      {brief.question && (
        <div style={row}>
          {check('question')}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={label}>A Colleague Needs an Answer</span>
            <span style={{ fontSize: 14.5, color: '#0F1923', lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{brief.question.text}</span>
            <span style={{ fontSize: 12.5, color: '#64748B' }}>
              {brief.question.author} · {brief.question.replies ? `${brief.question.replies} repl${brief.question.replies === 1 ? 'y' : 'ies'} so far` : 'No answers yet'}
            </span>
            {brief.question.kind === 'case' && brief.question.href ? (
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <Link href={brief.question.href} onClick={() => tick('question')} style={{ ...btn, background: '#1D4ED8', color: '#fff', border: 'none' }}>Answer on the Case</Link>
                {!done.has('question') && <button type="button" onClick={() => tick('question')} style={{ ...btn, border: 'none', color: '#64748B' }}>Skip</button>}
              </div>
            ) : answered ? (
              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#166534' }}>✓ Thanks for answering. They will get an alert.</span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <label htmlFor="brief-answer" style={{ position: 'absolute', left: -9999 }}>Your Answer</label>
                <textarea id="brief-answer" value={answer} onChange={e => setAnswer(e.target.value)} maxLength={1000} placeholder="Share what you would do"
                  style={{ minHeight: 56, border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 12px', resize: 'vertical', fontSize: 14, fontFamily: 'var(--font-body)', background: '#F8FAFC', color: '#0F1923' }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={sendAnswer} disabled={busy || answer.trim().length < 2}
                    style={{ ...btn, background: '#1D4ED8', color: '#fff', border: 'none', opacity: busy || answer.trim().length < 2 ? 0.55 : 1 }}>Send Answer</button>
                  {!done.has('question') && <button type="button" onClick={() => tick('question')} style={{ ...btn, border: 'none', color: '#64748B' }}>Skip</button>}
                </div>
                {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
              </div>
            )}
          </div>
        </div>
      )}
      {!full && <Link href="/brief" style={{ fontSize: 12.5, color: '#64748B', textDecoration: 'none', alignSelf: 'flex-end' }}>Open Full Brief</Link>}
    </section>
  )
}
