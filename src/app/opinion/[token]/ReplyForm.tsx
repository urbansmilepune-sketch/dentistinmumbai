'use client'

// One-tap reply on /opinion/<token>. Non-members also give their name.

import { useState } from 'react'

export default function ReplyForm({ token, askName, defaultName, after }: {
  token: string
  /** Non-members: ask for their name (prefilled with what the asker typed). */
  askName: boolean
  defaultName: string
  after: { public: React.ReactNode; private: React.ReactNode }
}) {
  const [text, setText] = useState('')
  const [name, setName] = useState(defaultName)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<null | 'public' | 'private'>(null)

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (text.trim().length < 2) { setErr('Write your opinion first.'); return }
    setBusy(true); setErr(null)
    try {
      const res = await fetch(`/api/opinion/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, name }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not send. Please try again.'); setBusy(false); return }
      setDone(data.public ? 'public' : 'private')
    } catch {
      setErr('Network error. Please try again.'); setBusy(false)
    }
  }

  if (done) return <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{done === 'public' ? after.public : after.private}</div>

  const input: React.CSSProperties = { width: '100%', fontSize: 16, padding: 12, borderRadius: 12, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)', boxSizing: 'border-box', background: '#fff', color: '#0F1923' }
  return (
    <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label htmlFor="op-text" style={{ fontSize: 14, fontWeight: 700, color: '#0F1923' }}>Your opinion</label>
      <textarea id="op-text" rows={5} maxLength={1000} value={text} onChange={e => setText(e.target.value)} disabled={busy}
        placeholder="What would you do? A line or two is enough." style={{ ...input, resize: 'vertical' }} />
      {askName && (
        <>
          <label htmlFor="op-name" style={{ fontSize: 14, fontWeight: 700, color: '#0F1923' }}>Your name</label>
          <input id="op-name" value={name} onChange={e => setName(e.target.value)} maxLength={60} disabled={busy} placeholder="Dr. …" style={{ ...input, minHeight: 46 }} />
        </>
      )}
      <button type="submit" disabled={busy} style={{ minHeight: 50, borderRadius: 12, border: 'none', background: busy ? '#93A8E8' : '#1D4ED8', color: '#fff', fontWeight: 800, fontSize: 16, cursor: busy ? 'default' : 'pointer', fontFamily: 'var(--font-body)' }}>
        {busy ? 'Sending…' : 'Send my opinion'}
      </button>
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B', fontWeight: 600 }}>{err}</p>}
    </form>
  )
}
