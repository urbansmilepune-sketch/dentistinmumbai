'use client'

// Join / Ask To Join (communities, 6 Dec 2026). With an invite code the
// dentist goes straight in, whatever the privacy setting.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

export default function JoinButton({ communityId, slug, privacy, code, full, big }: {
  communityId: string; slug: string; privacy: 'open' | 'ask' | 'private'; code?: string | null; full?: boolean; big?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<'idle' | 'pending'>('idle')
  const [error, setError] = useState('')
  const direct = privacy === 'open' || !!code

  async function join() {
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/communities/${communityId}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code || null }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Could not join. Please try again.'); return }
      if (data.state === 'pending') { setState('pending'); return }
      router.push(`/c/${slug}`)
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally { setBusy(false) }
  }

  if (state === 'pending') return <p role="status" style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#166534' }}>Request sent. The admin will approve you soon.</p>
  const style = big ? { ...c.btn, minHeight: 50, width: '100%' } : full ? { ...c.btnGhost, width: '100%' } : c.btnGhost
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: full || big ? '100%' : undefined }}>
      <button type="button" onClick={join} disabled={busy} style={{ ...style, opacity: busy ? 0.6 : 1 }}>
        {busy ? 'Joining…' : direct ? 'Join' : 'Ask To Join'}
      </button>
      {error && <span role="alert" style={{ fontSize: 13, color: '#991B1B', fontWeight: 600 }}>{error}</span>}
    </div>
  )
}
