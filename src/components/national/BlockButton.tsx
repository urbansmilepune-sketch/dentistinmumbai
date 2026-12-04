'use client'
// Block / Unblock on a dentist's profile (4 Dec 2026). Private: they aren't told.
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function BlockButton({ dentistId, name, initialBlocked }: { dentistId: string; name: string; initialBlocked: boolean }) {
  const [blocked, setBlocked] = useState(initialBlocked)
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  async function go() {
    if (!blocked && !window.confirm(`Block ${name}? You won't see their cases, posts or replies, and you can't message each other. They aren't told. You can unblock them anytime.`)) return
    setBusy(true)
    const r = await fetch('/api/dentist-blocks', { method: blocked ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentistId }) }).catch(() => null)
    setBusy(false)
    if (!r?.ok) { window.alert(blocked ? 'Could not unblock. Please try again.' : 'Could not block. Please try again.'); return }
    setBlocked(!blocked)
    router.refresh()
  }
  return (
    <button type="button" onClick={go} disabled={busy}
      style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: blocked ? '#0F1923' : '#B91C1C', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.6 : 1 }}>
      {blocked ? 'Unblock' : 'Block'}
    </button>
  )
}
