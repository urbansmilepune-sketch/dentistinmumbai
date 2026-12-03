'use client'

// One-tap WhatsApp share for an Ask DentistIn answer (1 Dec 2026).
// The link carries the sharer's invite code (?by=), so the preview card
// says "Shared by Dr X ✓ Verified dentist" and a colleague who joins from
// it is credited to the sharer. Also saves the tall card for WhatsApp
// Status. Counts an ask_share event for the sharer.

import { useState } from 'react'

export default function AskShare({ url, text, storyUrl, sharerId }: { url: string; text: string; storyUrl: string; sharerId: string }) {
  const [copied, setCopied] = useState(false)
  function track() {
    fetch('/api/analytics/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentist_id: sharerId, event_type: 'ask_share' }) }).catch(() => {})
  }
  const btn: React.CSSProperties = { minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`} target="_blank" rel="noopener noreferrer" onClick={track}
        style={{ ...btn, background: '#25D366', borderColor: '#25D366', color: '#fff' }}>
        Share on WhatsApp
      </a>
      <a href={storyUrl} download="ask-dentistin.png" onClick={track} style={btn}>Save Card for Status</a>
      <button type="button" style={btn} onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); track(); setTimeout(() => setCopied(false), 2000) } catch { /* ignore */ }
      }}>{copied ? 'Link Copied ✓' : 'Copy Link'}</button>
    </div>
  )
}
