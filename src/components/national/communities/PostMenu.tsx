'use client'

// "…" actions on a community post or reply: Mark Solved, Pin, Delete, Report.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

type Action = 'solve' | 'unsolve' | 'pin' | 'unpin' | 'delete' | 'restore' | 'report' | 'helpful' | 'unhelpful'
const LABEL: Record<Action, string> = {
  solve: 'Mark Solved', unsolve: 'Mark Not Solved', pin: 'Pin To Top', unpin: 'Unpin', delete: 'Delete', restore: 'Show Again',
  report: 'Report', helpful: 'Mark Helpful', unhelpful: 'Not Helpful',
}

export default function PostMenu({ postId, replyId, actions, afterDelete }: { postId: string; replyId?: string; actions: Action[]; afterDelete?: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState('')
  if (!actions.length) return null

  async function run(a: Action) {
    setMsg('')
    if (a === 'report' && !reporting) { setReporting(true); return }
    if (a === 'delete' && !window.confirm(replyId ? 'Delete this reply?' : 'Delete this post?')) return
    let res: Response | null = null
    if (a === 'report') {
      res = await fetch(`/api/community-posts/${postId}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason, replyId: replyId || null }) }).catch(() => null)
    } else if (a === 'helpful' || a === 'unhelpful') {
      res = await fetch(`/api/community-posts/${postId}/helpful`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ replyId, helpful: a === 'helpful' }) }).catch(() => null)
    } else if (replyId && a === 'delete') {
      res = await fetch(`/api/community-replies/${replyId}`, { method: 'DELETE' }).catch(() => null)
    } else {
      res = await fetch(`/api/community-posts/${postId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: a }) }).catch(() => null)
    }
    const data = res ? await res.json().catch(() => ({})) : {}
    if (!res?.ok) { setMsg(data.error || 'Could not do that. Please try again.'); return }
    setOpen(false); setReporting(false)
    if (a === 'report') { setMsg('Thanks. The admin will look at it.'); return }
    if (a === 'delete' && afterDelete) router.push(afterDelete)
    router.refresh()
  }

  // A single action (Mark Helpful on a reply) shows as a plain button.
  if (actions.length === 1 && (actions[0] === 'helpful' || actions[0] === 'unhelpful')) {
    return <button type="button" onClick={() => run(actions[0])} style={{ ...c.btnPlain, minHeight: 32, fontSize: 12.5 }}>{LABEL[actions[0]]}</button>
  }

  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
      <button type="button" aria-label="More actions" aria-expanded={open} onClick={() => { setOpen(o => !o); setReporting(false) }}
        style={{ width: 40, height: 36, borderRadius: 8, border: '1px solid transparent', background: 'transparent', cursor: 'pointer', fontSize: 20, color: '#475569', lineHeight: 1 }}>⋯</button>
      {open && (
        <span style={{ position: 'absolute', top: 38, right: 0, zIndex: 5, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 10, boxShadow: '0 8px 24px rgba(15,25,35,.12)', padding: 6, display: 'flex', flexDirection: 'column', minWidth: 200, gap: 2 }}>
          {reporting ? (
            <span style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 6 }}>
              <label style={{ ...c.label, display: 'flex', flexDirection: 'column', gap: 4 }}>What is wrong?
                <input value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="e.g. selling, patient face, rude" style={{ ...c.input, minHeight: 40, fontSize: 14 }} />
              </label>
              <button type="button" onClick={() => run('report')} style={{ ...c.btn, minHeight: 38, fontSize: 14, background: '#9A2A1C' }}>Send Report</button>
            </span>
          ) : actions.map(a => (
            <button key={a} type="button" onClick={() => run(a)} style={{ textAlign: 'left', minHeight: 40, padding: '0 10px', borderRadius: 6, border: 0, background: 'transparent', cursor: 'pointer', fontSize: 14, color: a === 'delete' || a === 'report' ? '#9A2A1C' : '#0F1923', fontFamily: 'var(--font-body)' }}>{LABEL[a]}</button>
          ))}
        </span>
      )}
      {msg && <span role="status" style={{ fontSize: 12.5, color: '#475569', marginTop: 4, maxWidth: 220, textAlign: 'right' }}>{msg}</span>}
    </span>
  )
}
