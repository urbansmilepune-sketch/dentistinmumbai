'use client'

// A community reply's text. The author can edit it in place (7 Dec 2026);
// deleting stays in the "⋯" menu.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

export default function ReplyBody({ replyId, body, mine, edited }: { replyId: string; body: string; mine: boolean; edited?: boolean }) {
  const router = useRouter()
  const [text, setText] = useState<string | null>(null)
  const [shown, setShown] = useState(body)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const textStyle: React.CSSProperties = { margin: 0, fontSize: 14.5, lineHeight: 1.55, color: '#1E293B', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }

  async function save() {
    if (text === null || text.trim().length < 2 || busy) return
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/community-replies/${replyId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Could not save. Please try again.'); return }
      setShown(data.body); setText(null)
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally { setBusy(false) }
  }

  if (text !== null) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label htmlFor={`edit-${replyId}`} style={{ position: 'absolute', left: -9999 }}>Edit your reply</label>
        <textarea id={`edit-${replyId}`} autoFocus maxLength={2000} value={text} onChange={e => setText(e.target.value)} style={{ ...c.input, minHeight: 90, resize: 'vertical' }} />
        {error && <span role="alert" style={{ fontSize: 13, fontWeight: 600, color: '#991B1B' }}>{error}</span>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => { setText(null); setError('') }} style={{ ...c.btnPlain, minHeight: 40 }}>Cancel</button>
          <button type="button" onClick={save} disabled={busy || text.trim().length < 2} style={{ ...c.btn, minHeight: 40, opacity: busy || text.trim().length < 2 ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    )
  }
  return (
    <>
      <p style={textStyle}>{shown}</p>
      {(mine || edited) && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12.5, color: '#64748B' }}>
          {edited && <span>Edited</span>}
          {mine && <button type="button" onClick={() => setText(shown)} style={{ background: 'none', border: 'none', padding: 0, minHeight: 32, cursor: 'pointer', color: '#475569', fontWeight: 600, fontSize: 12.5, fontFamily: 'var(--font-body)' }}>Edit</button>}
        </div>
      )}
    </>
  )
}
