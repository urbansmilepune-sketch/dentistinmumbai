'use client'

// Alerts card on the dentist home, in the store app only (1 Dec 2026).
// Hidden in browsers and in app builds without Firebase. Asks only after a
// tap, never on first open. Once alerts are allowed it offers "Send a test
// alert", which says in plain words what is wrong if nothing arrives; the
// card hides for good after a test reaches the phone.

import { useEffect, useState } from 'react'
import { APP_TOKEN_EVENT, alertPermission, enableAlerts, type AlertPermission } from '@/lib/appBridge'

const TESTED_KEY = 'din-app-alert-tested'

function tested(): boolean {
  try { return localStorage.getItem(TESTED_KEY) === '1' } catch { return false }
}

export default function AppAlertsCard() {
  const [perm, setPerm] = useState<AlertPermission>('unavailable')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(true)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setDone(tested())
    alertPermission().then(setPerm)
    const onToken = (e: Event) => {
      const d = (e as CustomEvent<{ ok: boolean; message: string }>).detail
      if (d && !d.ok) setNote({ ok: false, text: d.message })
    }
    window.addEventListener(APP_TOKEN_EVENT, onToken)
    return () => window.removeEventListener(APP_TOKEN_EVENT, onToken)
  }, [])
  if (perm === 'unavailable' || (perm === 'granted' && done)) return null

  async function turnOn() {
    setBusy(true)
    setPerm(await enableAlerts())
    setBusy(false)
  }

  async function test() {
    setBusy(true)
    setNote({ ok: true, text: 'Sending in 5 seconds. You can go to your home screen to see it arrive.' })
    try {
      const r = await fetch('/api/app/push-test', { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (d?.status === 'sent') {
        setNote({ ok: true, text: 'Sent. If you saw it, alerts are working.' })
        try { localStorage.setItem(TESTED_KEY, '1') } catch { /* ignore */ }
      } else {
        setNote({ ok: false, text: d?.message || `Test failed (${r.status}).` })
      }
    } catch {
      setNote({ ok: false, text: 'Could not reach DentistIn. Check the internet and try again.' })
    }
    setBusy(false)
  }

  const button = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} disabled={busy}
      style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.6 : 1, flexShrink: 0 }}>
      {busy ? '…' : label}
    </button>
  )

  return (
    <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 14, padding: 14 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923' }}>
            {perm === 'granted' ? 'Alerts are on' : 'Turn on alerts'}
          </div>
          <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.45 }}>
            {perm === 'denied'
              ? 'Alerts are off for DentistIn. Turn them on in your phone Settings > Apps > DentistIn > Notifications.'
              : perm === 'granted'
                ? 'Send yourself a test to check this phone gets them.'
                : 'Know when a colleague asks your opinion, replies to your case, or a patient books.'}
          </div>
        </div>
        {perm === 'prompt' && button('Allow', turnOn)}
        {perm === 'granted' && button('Send test', test)}
      </div>
      {note && (
        <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.45, color: note.ok ? '#1E3A8A' : '#B91C1C' }}>{note.text}</div>
      )}
    </div>
  )
}
