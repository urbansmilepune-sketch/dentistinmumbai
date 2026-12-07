'use client'

// Difficult Patient Corner forms (6 Dec 2026): new post, reply, report, delete.
import { useState } from 'react'
import { btn, primary, field, usePost, ErrLine, ActionButton } from './LoveButtons'

export function CornerComposer() {
  const [body, setBody] = useState('')
  const [anonymous, setAnonymous] = useState(true)
  const { post, busy, err } = usePost()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label htmlFor="corner-body" style={{ fontWeight: 700, fontSize: 14 }}>What Happened?</label>
      <textarea id="corner-body" value={body} onChange={e => setBody(e.target.value)} maxLength={2000}
        placeholder="e.g. A patient refuses to pay the balance after an RCT and is threatening a bad review. How would you handle it?"
        style={{ ...field, minHeight: 96 }} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: '#334155' }}>
        <input type="checkbox" checked={anonymous} onChange={e => setAnonymous(e.target.checked)} style={{ width: 18, height: 18 }} />
        Post anonymously (colleagues see &ldquo;A dentist in your city&rdquo;)
      </label>
      <div><button type="button" disabled={busy || body.trim().length < 20} style={{ ...primary, opacity: busy || body.trim().length < 20 ? 0.55 : 1 }}
        onClick={async () => { if (await post('/api/corner', { body, anonymous })) setBody('') }}>Ask Colleagues</button></div>
      <ErrLine err={err} />
    </div>
  )
}

export function CornerReplyBox({ postId }: { postId: string }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const { post, busy, err } = usePost()
  if (!open) return <button type="button" style={btn} onClick={() => setOpen(true)}>Share How You&apos;d Handle It</button>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={1000} aria-label="Your Reply" placeholder="What worked for you in a similar situation" style={{ ...field, minHeight: 70 }} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5, color: '#334155' }}>
        <input type="checkbox" checked={anonymous} onChange={e => setAnonymous(e.target.checked)} style={{ width: 16, height: 16 }} />
        Reply anonymously
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy || body.trim().length < 2} style={{ ...primary, opacity: busy || body.trim().length < 2 ? 0.55 : 1 }}
          onClick={async () => { if (await post('/api/corner/replies', { postId, body, anonymous })) { setBody(''); setOpen(false) } }}>Send</button>
        <button type="button" style={btn} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <ErrLine err={err} />
    </div>
  )
}

export function CornerReport({ postId, replyId }: { postId?: string; replyId?: string }) {
  const [done, setDone] = useState(false)
  const { post, busy } = usePost()
  if (done) return <span style={{ fontSize: 12, color: '#64748B' }}>Reported. Thank you.</span>
  return (
    <button type="button" disabled={busy} onClick={async () => { if (await post('/api/corner/report', { postId, replyId })) setDone(true) }}
      style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: '#94A3B8', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Report</button>
  )
}

export function CornerDelete({ postId }: { postId: string }) {
  return <ActionButton url="/api/corner/hide" body={{ postId }} label="Delete" confirmText="Delete your post?" />
}
