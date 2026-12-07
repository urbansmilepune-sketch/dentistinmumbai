'use client'

// Reply / opinion box under a community post.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

export default function ReplyBox({ postId, isCase }: { postId: string; isCase: boolean }) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/community-posts/${postId}/replies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Could not send. Please try again.'); return }
      setText('')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={send} style={{ ...c.card, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label htmlFor="cm-reply" style={c.label}>{isCase ? 'Your Opinion' : 'Your Reply'}</label>
      <textarea id="cm-reply" required maxLength={2000} value={text} onChange={e => setText(e.target.value)}
        placeholder={isCase ? 'What would you do, and why?' : 'Write a reply'} style={{ ...c.input, minHeight: 90, resize: 'vertical' }} />
      {error && <span role="alert" style={{ fontSize: 13, fontWeight: 600, color: '#991B1B' }}>{error}</span>}
      <button type="submit" disabled={busy || text.trim().length < 2} style={{ ...c.btn, alignSelf: 'flex-end', opacity: busy || text.trim().length < 2 ? 0.6 : 1 }}>{busy ? 'Sending…' : 'Send'}</button>
    </form>
  )
}
