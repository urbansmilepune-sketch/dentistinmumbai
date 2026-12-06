'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

export default function LeaveButton({ communityId, name, pending }: { communityId: string; name: string; pending?: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function leave() {
    if (!window.confirm(pending ? 'Cancel your request to join?' : `Leave ${name}?`)) return
    setBusy(true); setError('')
    const res = await fetch(`/api/communities/${communityId}/leave`, { method: 'POST' }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (!res?.ok) { setError(data.error || 'Could not leave.'); return }
    router.push('/communities')
    router.refresh()
  }
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" onClick={leave} disabled={busy} style={{ ...c.btnPlain, color: '#9A2A1C', minHeight: 40 }}>{pending ? 'Cancel Request' : 'Leave Community'}</button>
      {error && <span role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{error}</span>}
    </span>
  )
}
