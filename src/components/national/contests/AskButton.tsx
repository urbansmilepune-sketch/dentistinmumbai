'use client'
// "Ask For Likes On WhatsApp · N Left" (DentistIn Contests, 5 Dec 2026).
// Counts one ask (max 5 per entry per month) and opens the dentist's own
// WhatsApp with the message ready; they pick who to send it to.
import { useState } from 'react'
import { ui } from './styles'

export default function AskButton({ entryId, left }: { entryId: string; left: number }) {
  const [asksLeft, setLeft] = useState(left)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ask = async () => {
    setBusy(true); setError(null)
    // Open the window first so the browser doesn't block it as a pop-up.
    const win = window.open('', '_blank')
    try {
      const r = await fetch(`/api/contests/entries/${entryId}/ask`, { method: 'POST' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not open WhatsApp.')
      setLeft(d.asksLeft)
      if (win) win.location.href = d.url
      else window.location.href = d.url
    } catch (e) {
      win?.close()
      setError((e as Error).message)
    } finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button type="button" onClick={ask} disabled={busy || asksLeft <= 0}
        style={{ ...ui.btn, background: asksLeft > 0 ? '#16A34A' : '#94A3B8', width: '100%' }}>
        {asksLeft > 0 ? `Ask For Likes On WhatsApp · ${asksLeft} Left` : 'All 5 Asks Used This Month'}
      </button>
      {error && <span role="alert" style={{ fontSize: 13, color: '#B91C1C' }}>{error}</span>}
    </div>
  )
}
