'use client'

// Admin › Welcome Queue (6 Dec 2026, features dentists will love). Every new
// dentist's first case or post from the last 3 days. Goal: a real reply
// within an hour. Red = over an hour and still nobody replied, so someone
// from the team (or a senior dentist) should answer now.

import { useEffect, useState } from 'react'
import type { NewcomerItem } from '@/lib/welcome'

const C = { text: '#0F172A', muted: '#475569', border: '#E2E8F0', soft: '#F8FAFC', blue: '#1877F2', green: '#15803D', red: '#B91C1C', amber: '#B45309' }

function waited(mins: number): string {
  if (mins < 60) return `${mins} min`
  if (mins < 1440) return `${Math.floor(mins / 60)} h ${mins % 60} min`
  return `${Math.floor(mins / 1440)} days`
}

export default function WelcomeTab() {
  const [data, setData] = useState<{ items: NewcomerItem[]; squad: number; now: number } | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    fetch('/api/admin/welcome-queue').then(r => r.json()).then(d => { if (d.error) setErr(d.error); else setData({ ...d, now: Date.now() }) }).catch(() => setErr('Could not load'))
  }, [])
  if (err) return <div style={{ color: C.red }}>{err}</div>
  if (!data) return <div style={{ color: C.muted }}>Loading…</div>

  const now = data.now
  const waiting = data.items.filter(i => i.firstReplyMins === null)
  const answered = data.items.filter(i => i.firstReplyMins !== null)
  const inHour = answered.filter(i => (i.firstReplyMins ?? 999) <= 60).length

  const row = (it: NewcomerItem) => {
    const age = Math.round((now - Date.parse(it.createdAt)) / 60000)
    const late = it.firstReplyMins === null && age > 60
    const url = it.href.startsWith('/') ? `https://dentistinindia.in${it.href}` : it.href
    return (
      <a key={it.id} href={url} target="_blank" rel="noreferrer" style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderTop: `1px solid ${C.border}`, textDecoration: 'none', color: C.text, background: late ? '#FEF2F2' : '#fff' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{it.authorName} <span style={{ fontWeight: 500, color: C.muted }}>· first {it.kind}</span></div>
          <div style={{ fontSize: 13, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.text}</div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12.5, whiteSpace: 'nowrap' }}>
          {it.firstReplyMins === null
            ? <span style={{ fontWeight: 800, color: late ? C.red : C.amber }}>No reply · {waited(age)}</span>
            : <span style={{ fontWeight: 700, color: it.firstReplyMins <= 60 ? C.green : C.amber }}>First reply in {waited(it.firstReplyMins)}</span>}
          <div style={{ color: C.muted }}>{it.replies} repl{it.replies === 1 ? 'y' : 'ies'}</div>
        </div>
      </a>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: C.text }}>Welcome Queue</h2>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          New dentists&apos; first case or post, last 3 days. Goal: a real reply within an hour. Red rows waited over an hour with no reply: open and welcome them.
          Welcome Squad members switched on: <b>{data.squad}</b> (they get a bell alert 10 minutes after a first post with no reply).
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {[['Waiting Now', waiting.length], ['First Posts (3 Days)', data.items.length], ['Answered within 1 Hour', answered.length ? `${inHour} of ${answered.length}` : '—']].map(([l, v]) => (
          <div key={String(l)} style={{ background: C.soft, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', fontWeight: 800, fontSize: 14 }}>Waiting for a Reply</div>
        {waiting.length ? waiting.map(row) : <div style={{ padding: '12px 14px', borderTop: `1px solid ${C.border}`, fontSize: 13, color: C.muted }}>Nobody is waiting. Every new dentist got a reply.</div>}
      </div>
      {answered.length > 0 && (
        <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', fontWeight: 800, fontSize: 14 }}>Already Welcomed</div>
          {answered.map(row)}
        </div>
      )}
    </div>
  )
}
