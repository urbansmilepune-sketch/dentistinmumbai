'use client'

// "Today Is Special" on the dentist's home (Milestones part 1, 6 Dec 2026).
// We prepare the milestone; one tap shares it with colleagues, then the
// dentist can make a status card for WhatsApp or Instagram. "Not This Year"
// hides it until next year. A birthday just shows the wishes so far.

import { useState } from 'react'
import Link from 'next/link'
import MilestoneShare from './MilestoneShare'

export interface TodayCard {
  kind: string
  occurredOn: string
  title: string
  big: string
  years: number
  daysAgo: number
  sharedId: string | null
  congrats: number
}

const BLUE = '#1877F2'

function when(daysAgo: number): string {
  return daysAgo === 0 ? 'Today' : daysAgo === 1 ? 'Yesterday' : `${daysAgo} days ago`
}

export default function TodayMilestoneCard({ card, firstName, dentistId }: { card: TodayCard; firstName: string; dentistId: string }) {
  const [sharedId, setSharedId] = useState(card.sharedId)
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (hidden) return null

  async function act(action: 'share' | 'skip') {
    if (busy) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/milestones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, kind: card.kind, occurredOn: card.occurredOn }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); return }
      if (action === 'skip') setHidden(true)
      else setSharedId(data.id || null)
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  const wrap: React.CSSProperties = { background: BLUE, color: '#fff', borderRadius: 16, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }
  const label: React.CSSProperties = { fontSize: 12, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: '#CFE4F6' }
  const ghost: React.CSSProperties = { flex: 1, minHeight: 44, borderRadius: 12, border: '1px solid #6FA9DA', background: 'transparent', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }

  if (card.kind === 'birthday') {
    return (
      <section style={wrap} aria-label="Your birthday">
        <div style={label}>Today Is Special</div>
        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 20 }}>Happy Birthday, {firstName}!</div>
        <div style={{ fontSize: 14, color: '#E3EFFA', lineHeight: 1.5 }}>
          {card.congrats > 0 ? `${card.congrats} colleague${card.congrats === 1 ? '' : 's'} wished you today.` : 'Colleagues who follow you can wish you today.'} From all of us at DentistIn, have a lovely day.
        </div>
      </section>
    )
  }

  return (
    <section style={wrap} aria-label="Your milestone">
      <div style={label}>{card.daysAgo === 0 ? 'Today Is Special' : `A Milestone, ${when(card.daysAgo)}`}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ width: 68, height: 68, borderRadius: 34, background: '#fff', color: BLUE, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ fontSize: 26, fontWeight: 800, lineHeight: 1 }}>{card.years}</span>
          <span style={{ fontSize: 10, fontWeight: 800 }}>{card.years === 1 ? 'YEAR' : 'YEARS'}</span>
        </div>
        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, lineHeight: 1.3 }}>{card.title}</div>
      </div>
      {sharedId ? (
        <>
          <div style={{ fontSize: 14, color: '#E3EFFA', lineHeight: 1.5 }}>
            Shared with your colleagues{card.congrats > 0 ? `. ${card.congrats} congratulated you so far` : ''}. Put it on your WhatsApp status too: patients see your booking link.
          </div>
          <div style={{ background: '#fff', borderRadius: 12, padding: 6, display: 'flex', justifyContent: 'center' }}>
            <MilestoneShare id={sharedId} title={card.title} dentistId={dentistId} />
          </div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 14, color: '#E3EFFA', lineHeight: 1.5 }}>We made a post for you. Share it with your colleagues?</div>
          <button type="button" onClick={() => act('share')} disabled={busy}
            style={{ minHeight: 46, borderRadius: 12, border: 'none', background: '#fff', color: BLUE, fontWeight: 800, fontSize: 15, cursor: 'pointer', opacity: busy ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
            Share On DentistIn
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => act('skip')} disabled={busy} style={ghost}>Not This Year</button>
            <Link href="/milestones" style={{ ...ghost, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>My Dates</Link>
          </div>
        </>
      )}
      {err && <div role="alert" style={{ fontSize: 13, color: '#FFE4E6' }}>{err}</div>}
      <div style={{ fontSize: 12, color: '#CFE4F6' }}>Anniversaries are safe for patients to see on your profile.</div>
    </section>
  )
}
