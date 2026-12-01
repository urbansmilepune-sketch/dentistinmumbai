'use client'

// Buttons under an Ask DentistIn answer: Attach to my case, Ask colleagues
// (posts a Question to the community feed), Helpful, Report a mistake.

import { useState } from 'react'
import Link from 'next/link'

type MyCase = { id: string; title: string }

const btn: React.CSSProperties = { minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }
const pri: React.CSSProperties = { ...btn, background: '#1D4ED8', borderColor: '#1D4ED8', color: '#fff' }

export default function AnswerActions(props: {
  id: string; isOwner: boolean; answered: boolean; question: string; short: string; link: string; myCases: MyCase[]; helpful: boolean
}) {
  const [panel, setPanel] = useState<'attach' | 'report' | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [helpful, setHelpful] = useState(props.helpful)
  const [note, setNote] = useState('')
  const [asked, setAsked] = useState(false)

  async function call(url: string, body: unknown, ok: string): Promise<boolean> {
    if (busy) return false
    setBusy(true); setMsg(null)
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, text: data?.error || 'Could not save. Please try again.' }); return false }
      setMsg({ ok: true, text: ok }); setPanel(null); return true
    } catch { setMsg({ ok: false, text: 'Network error. Please try again.' }); return false }
    finally { setBusy(false) }
  }

  const colleaguesBody = props.answered
    ? `${props.question}\n\nAsk DentistIn's research summary: ${props.short}\n\nWhat do you do in your practice? ${props.link}`
    : `${props.question}\n\nI couldn't find strong research on this. What do you do in your practice?`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {props.isOwner && props.answered && <button type="button" style={pri} onClick={() => { setPanel(panel === 'attach' ? null : 'attach'); setMsg(null) }}>Attach to my case</button>}
        {props.isOwner && (
          <button type="button" style={props.answered ? btn : pri} disabled={busy || asked}
            onClick={async () => { if (await call('/api/network-posts', { kind: 'question', body: colleaguesBody.slice(0, 2000) }, 'Posted to dentists across India. Replies show in your feed and alerts.')) setAsked(true) }}>
            {asked ? 'Asked colleagues ✓' : 'Ask colleagues'}
          </button>
        )}
        {props.isOwner && !props.answered && <Link href="/cases/new" style={{ ...btn, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Post as a case</Link>}
        {props.isOwner && props.answered && (
          <button type="button" style={btn} disabled={busy || helpful}
            onClick={async () => { if (await call(`/api/ask/${props.id}/feedback`, { kind: 'helpful' }, 'Thanks. This helps us improve answers.')) setHelpful(true) }}>
            {helpful ? 'Helpful ✓' : '👍 Helpful'}
          </button>
        )}
        {props.answered && <button type="button" style={btn} onClick={() => { setPanel(panel === 'report' ? null : 'report'); setMsg(null) }}>Report a mistake</button>}
      </div>

      {panel === 'attach' && (
        <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, color: '#475569' }}>The answer shows on the case as an &quot;Evidence note&quot;, with its sources.</div>
          {props.myCases.length === 0 && <div style={{ fontSize: 14 }}>You have no cases yet. <Link href="/cases/new" style={{ color: '#1D4ED8', fontWeight: 700 }}>Post a case</Link> first, then come back here.</div>}
          {props.myCases.map(c => (
            <button key={c.id} type="button" disabled={busy} onClick={() => call(`/api/ask/${props.id}/attach`, { caseId: c.id }, `Attached to "${c.title}".`)}
              style={{ ...btn, textAlign: 'left', fontWeight: 500, padding: '10px 12px', height: 'auto' }}>{c.title}</button>
          ))}
        </div>
      )}
      {panel === 'report' && (
        <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label htmlFor="ask-report" style={{ fontSize: 13.5, color: '#475569' }}>What is wrong? The DentistIn team checks every report.</label>
          <textarea id="ask-report" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)}
            style={{ width: '100%', fontSize: 16, padding: 10, borderRadius: 10, border: '1px solid #CBD5E1', fontFamily: 'var(--font-body)', boxSizing: 'border-box' }} />
          <div><button type="button" style={pri} disabled={busy} onClick={() => call(`/api/ask/${props.id}/feedback`, { kind: 'report', note }, 'Thanks. Sent to the DentistIn team for review.')}>Send report</button></div>
        </div>
      )}
      {msg && <p role="status" style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: msg.ok ? '#166534' : '#991B1B' }}>{msg.text}</p>}
    </div>
  )
}
