'use client'

// "With Dr X and Dr Y" under a case or post, and, for a dentist who is
// tagged, their own controls (approved mockup, screens 2 and 4): Approve
// (Review Tags First), Remove Me, Hide From My Profile, Stop Dr X Tagging Me.
// The person who tagged them is not told.
import { useState } from 'react'
import Link from 'next/link'
import type { Mention } from './MentionText'

export interface TagRow extends Mention { tagId: string; status: 'live' | 'pending'; hidden: boolean }

const btn: React.CSSProperties = { minHeight: 34, padding: '0 12px', borderRadius: 17, border: '1px solid #CBD5E1', background: '#fff', color: '#0F172A', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }

export default function TaggedBar({ tags, meId, byName, what = 'case' }: { tags: TagRow[]; meId: string | null; byName: string; what?: 'case' | 'post' }) {
  const [rows, setRows] = useState(tags)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const live = rows.filter(t => t.status === 'live')
  const mine = meId ? rows.find(t => t.id === meId) : undefined
  if (!live.length && !mine) return null

  async function act(action: 'remove' | 'hide' | 'show' | 'approve' | 'stop') {
    if (!mine || busy) return
    setBusy(true); setMsg(null)
    try {
      const res = await fetch(`/api/tags/${mine.tagId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg(data?.error || 'Could not save. Please try again.'); return }
      if (action === 'remove' || action === 'stop') {
        setRows(r => r.filter(t => t.tagId !== mine.tagId))
        setMsg(action === 'stop' ? `Removed. ${byName} can't tag you again.` : 'You are no longer tagged.')
      } else if (action === 'approve') setRows(r => r.map(t => (t.tagId === mine.tagId ? { ...t, status: 'live' } : t)))
      else setRows(r => r.map(t => (t.tagId === mine.tagId ? { ...t, hidden: action === 'hide' } : t)))
    } catch { setMsg('Network error. Please try again.') } finally { setBusy(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {live.length > 0 && (
        <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.5 }}>
          With{' '}
          {live.map((t, i) => (
            <span key={t.tagId}>
              {i > 0 && (i === live.length - 1 ? ' and ' : ', ')}
              <Link href={`/professional/${t.slug}`} style={{ color: '#1877F2', fontWeight: 600, textDecoration: 'none' }}>{t.name}</Link>
            </span>
          ))}
        </div>
      )}
      {mine && (
        <div style={{ background: '#EAF2FE', borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, color: '#0F172A', fontWeight: 600 }}>
            {mine.status === 'pending' ? `${byName} tagged you. It shows only after you approve.` : `You are tagged in this ${what}.`}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {mine.status === 'pending' && <button type="button" disabled={busy} onClick={() => act('approve')} style={{ ...btn, background: '#1877F2', borderColor: '#1877F2', color: '#fff' }}>Approve</button>}
            <button type="button" disabled={busy} onClick={() => act('remove')} style={btn}>Remove Me</button>
            {mine.status === 'live' && (mine.hidden
              ? <button type="button" disabled={busy} onClick={() => act('show')} style={btn}>Show On My Profile</button>
              : <button type="button" disabled={busy} onClick={() => act('hide')} style={btn}>Hide From My Profile</button>)}
            <button type="button" disabled={busy} onClick={() => act('stop')} style={btn}>Stop {byName} Tagging Me</button>
          </div>
        </div>
      )}
      {msg && <div role="status" style={{ fontSize: 13, color: '#475569' }}>{msg}</div>}
    </div>
  )
}
