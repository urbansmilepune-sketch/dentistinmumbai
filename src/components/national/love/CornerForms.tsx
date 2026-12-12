'use client'

// Ask Anonymously forms (12 Dec 2026, was the Difficult Patient Corner):
// ask, answer, edit a sent-back question, helpful, report, delete.
import { useState } from 'react'
import { btn, primary, field, usePost, ErrLine, ActionButton } from './LoveButtons'
import { TOPICS, REPORT_REASONS } from '@/lib/cornerTopics'

const chip = (on: boolean): React.CSSProperties => ({ ...btn, minHeight: 36, borderRadius: 999, fontWeight: on ? 700 : 500, background: on ? '#1877F2' : '#fff', color: on ? '#fff' : '#0F172A', borderColor: on ? '#1877F2' : '#CBD5E1' })

function TopicPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Topic" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {TOPICS.map(t => <button key={t.key} type="button" role="radio" aria-checked={value === t.key} style={chip(value === t.key)} onClick={() => onChange(t.key)}>{t.label}</button>)}
    </div>
  )
}

export function CornerComposer() {
  const [body, setBody] = useState('')
  const [topic, setTopic] = useState('')
  const [sent, setSent] = useState(false)
  const { post, busy, err } = usePost()
  const ready = !!topic && body.trim().length >= 20
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>Topic</div>
      <TopicPicker value={topic} onChange={setTopic} />
      <label htmlFor="corner-body" style={{ fontWeight: 700, fontSize: 14 }}>Your Question</label>
      <textarea id="corner-body" value={body} onChange={e => { setBody(e.target.value); setSent(false) }} maxLength={2000}
        placeholder="e.g. My new clinic made ₹1 lakh in month one, then ₹80k, ₹50k, ₹80k. Is this normal?"
        style={{ ...field, minHeight: 110, fontSize: 16 }} />
      <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: 12, padding: 12, fontSize: 13.5, lineHeight: 1.55, color: '#0F172A' }}>
        <b>What &ldquo;anonymous&rdquo; means here</b>
        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
          <li>Other dentists never see your name, photo, city or clinic. They see only your state and years in practice.</li>
          <li>The dentistIN team can see who asked, only to stop misuse. We never share it.</li>
          <li>Don&apos;t name patients, dentists, clinics or colleges. Those questions are sent back.</li>
        </ul>
      </div>
      <div><button type="button" disabled={busy || !ready} style={{ ...primary, opacity: busy || !ready ? 0.55 : 1 }}
        onClick={async () => { if (await post('/api/corner', { body, topic })) { setBody(''); setTopic(''); setSent(true) } }}>Send For Check</button></div>
      {sent && <div role="status" style={{ fontSize: 13.5, color: '#15803D', fontWeight: 600 }}>Sent. Our team checks it, usually within a few hours. It shows above until then.</div>}
      <ErrLine err={err} />
    </div>
  )
}

export function CornerEdit({ postId, body: start, topic: startTopic }: { postId: string; body: string; topic: string }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState(start)
  const [topic, setTopic] = useState(startTopic)
  const { post, busy, err } = usePost()
  if (!open) return <button type="button" style={primary} onClick={() => setOpen(true)}>Edit Question</button>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      <TopicPicker value={topic} onChange={setTopic} />
      <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={2000} aria-label="Your Question" style={{ ...field, minHeight: 100, fontSize: 16 }} />
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy || body.trim().length < 20} style={{ ...primary, opacity: busy ? 0.55 : 1 }}
          onClick={async () => { if (await post('/api/corner/edit', { postId, body, topic })) setOpen(false) }}>Send Again</button>
        <button type="button" style={btn} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <ErrLine err={err} />
    </div>
  )
}

export function CornerReplyBox({ postId }: { postId: string }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const { post, busy, err } = usePost()
  if (!open) return <button type="button" style={btn} onClick={() => setOpen(true)}>Answer</button>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={1000} aria-label="Your Answer" placeholder="Share what worked for you" style={{ ...field, minHeight: 70, fontSize: 16 }} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5, color: '#334155' }}>
        <input type="checkbox" checked={anonymous} onChange={e => setAnonymous(e.target.checked)} style={{ width: 18, height: 18 }} />
        Answer without my name
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy || body.trim().length < 2} style={{ ...primary, opacity: busy || body.trim().length < 2 ? 0.55 : 1 }}
          onClick={async () => { if (await post('/api/corner/replies', { postId, body, anonymous })) { setBody(''); setOpen(false) } }}>Post Answer</button>
        <button type="button" style={btn} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <ErrLine err={err} />
    </div>
  )
}

export function CornerHelpful({ postId, count, helped }: { postId: string; count: number; helped: boolean }) {
  const { post, busy } = usePost()
  return (
    <button type="button" disabled={busy} aria-pressed={helped} onClick={() => post('/api/corner/helpful', { postId })}
      style={{ ...btn, minHeight: 36, color: helped ? '#1877F2' : '#0F172A', borderColor: helped ? '#1877F2' : '#CBD5E1' }}>Helpful{count ? ` ${count}` : ''}</button>
  )
}

export function CornerReport({ postId, replyId }: { postId?: string; replyId?: string }) {
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)
  const { post, busy, err } = usePost()
  if (done) return <span style={{ fontSize: 12, color: '#64748B' }}>Reported. Thank you.</span>
  if (open) {
    return (
      <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 12.5, color: '#334155' }}>Why?</span>
        {REPORT_REASONS.map(r => (
          <button key={r} type="button" disabled={busy} style={{ ...btn, minHeight: 32, fontSize: 12, fontWeight: 500 }}
            onClick={async () => { if (await post('/api/corner/report', { postId, replyId, reason: r })) setDone(true) }}>{r}</button>
        ))}
        <button type="button" style={{ ...btn, minHeight: 32, fontSize: 12 }} onClick={() => setOpen(false)}>Cancel</button>
        <ErrLine err={err} />
      </span>
    )
  }
  return (
    <button type="button" onClick={() => setOpen(true)}
      style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: '#94A3B8', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Report</button>
  )
}

export function CornerDelete({ postId }: { postId: string }) {
  return <ActionButton url="/api/corner/hide" body={{ postId }} label="Delete" confirmText="Delete your question?" />
}
