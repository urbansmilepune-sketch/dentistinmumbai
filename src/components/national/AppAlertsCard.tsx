'use client'

// "Turn on alerts" card on the dentist home, in the store app only
// (1 Dec 2026). Hidden in browsers, in app builds without Firebase, and
// once alerts are on. Asking only after a tap, never on first open.

import { useEffect, useState } from 'react'
import { alertPermission, enableAlerts, type AlertPermission } from '@/lib/appBridge'

export default function AppAlertsCard() {
  const [perm, setPerm] = useState<AlertPermission>('unavailable')
  const [busy, setBusy] = useState(false)

  useEffect(() => { alertPermission().then(setPerm) }, [])
  if (perm === 'unavailable' || perm === 'granted') return null

  async function turnOn() {
    setBusy(true)
    setPerm(await enableAlerts())
    setBusy(false)
  }

  return (
    <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 14, padding: 14, display: 'flex', gap: 12, alignItems: 'center' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923' }}>Turn on alerts</div>
        <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.45 }}>
          {perm === 'denied'
            ? 'Alerts are off for DentistIn. Turn them on in your phone Settings > Apps > DentistIn > Notifications.'
            : 'Know when a colleague asks your opinion, replies to your case, or a patient books.'}
        </div>
      </div>
      {perm === 'prompt' && (
        <button type="button" onClick={turnOn} disabled={busy}
          style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.6 : 1, flexShrink: 0 }}>
          {busy ? '…' : 'Allow'}
        </button>
      )}
    </div>
  )
}
