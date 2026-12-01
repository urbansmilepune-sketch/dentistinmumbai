'use client'

// Buttons on /consultants/requests. Consultant: Accept / Suggest another day
// / Can't this time (the same as the WhatsApp buttons). GP: confirm the
// suggested day, cancel, and the private after-visit rating.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Props {
  id: string
  side: 'consultant' | 'gp'
  status: string
  suggestedDay: string | null
  rating: string | null
}

const btn = (primary: boolean): React.CSSProperties => ({ minHeight: 44, padding: '0 14px', borderRadius: 10, border: primary ? 'none' : '1px solid #CBD5E1', background: primary ? '#1D4ED8' : '#fff', color: primary ? '#fff' : '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' })

export default function RequestActions({ id, side, status, suggestedDay, rating }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [askDay, setAskDay] = useState(false)
  const [day, setDay] = useState('')
  const [rated, setRated] = useState(rating)

  async function act(action: string, extra: Record<string, string> = {}) {
    if (busy) return
    setBusy(true); setErr(null)
    try {
      const res = await fetch(`/api/consultants/requests/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not save. Please try again.'); return }
      setMsg(j.message || 'Saved.')
      if (action === 'rate') setRated(extra.rating)
      else router.refresh()
    } catch {
      setErr('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap' }
  let body: React.ReactNode = null

  if (side === 'consultant' && status === 'sent') {
    body = askDay ? (
      <form onSubmit={e => { e.preventDefault(); act('other_day', { day }) }} style={row}>
        <input aria-label="Day and time that works" value={day} onChange={e => setDay(e.target.value)} required maxLength={80} placeholder="Sat 5 Dec, 11 AM to 3 PM"
          style={{ flex: '1 1 200px', minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 16, fontFamily: 'var(--font-body)' }} />
        <button type="submit" disabled={busy} style={btn(true)}>Send</button>
        <button type="button" onClick={() => setAskDay(false)} style={btn(false)}>Back</button>
      </form>
    ) : (
      <div style={row}>
        <button type="button" disabled={busy} onClick={() => act('accept')} style={btn(true)}>Accept</button>
        <button type="button" disabled={busy} onClick={() => setAskDay(true)} style={btn(false)}>Suggest another day</button>
        <button type="button" disabled={busy} onClick={() => act('decline')} style={btn(false)}>Can&apos;t this time</button>
      </div>
    )
  } else if (side === 'gp' && status === 'other_day' && suggestedDay) {
    body = (
      <div style={row}>
        <button type="button" disabled={busy} onClick={() => act('accept_suggested')} style={btn(true)}>Confirm {suggestedDay}</button>
        <button type="button" disabled={busy} onClick={() => act('cancel')} style={btn(false)}>Cancel request</button>
      </div>
    )
  } else if (side === 'gp' && status === 'accepted') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, color: '#64748B' }}>After the visit: how did it go? Private, only DentistIn sees it.</span>
        <div style={row}>
          {[['good', 'Good'], ['okay', 'Okay'], ['problem', 'Problem']].map(([v, l]) => (
            <button key={v} type="button" disabled={busy} aria-pressed={rated === v} onClick={() => act('rate', { rating: v })}
              style={{ ...btn(false), ...(rated === v ? { background: '#E6F6F4', borderColor: '#0F766E', color: '#0F766E' } : {}) }}>{l}</button>
          ))}
          <button type="button" disabled={busy} onClick={() => act('cancel')} style={{ ...btn(false), color: '#991B1B' }}>Cancel visit</button>
        </div>
      </div>
    )
  } else if (side === 'gp' && (status === 'sent' || status === 'other_day')) {
    body = <div style={row}><button type="button" disabled={busy} onClick={() => act('cancel')} style={btn(false)}>Cancel request</button></div>
  }
  if (!body && !msg && !err) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {body}
      {msg && <p style={{ margin: 0, fontSize: 13.5, color: '#166534' }}>{msg}</p>}
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B' }}>{err}</p>}
    </div>
  )
}
