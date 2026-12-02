'use client'

// Mounted on every page (root layout). In the store app it:
//  - saves this phone's alert token for the signed-in dentist
//  - opens the right page when an alert is tapped
// In a normal browser it renders nothing and does nothing.

import { useEffect } from 'react'
import { APP_TOKEN_EVENT, appPlatform, isNativeApp, onApp, registerIfAllowed } from '@/lib/appBridge'

const APP_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(dentistinindia\.in|dentistin[a-z]+\.(in|com))(\/|$)/i

// The alerts card on the dentist home listens for this to show a problem.
function tokenStatus(ok: boolean, message: string) {
  window.dispatchEvent(new CustomEvent(APP_TOKEN_EVENT, { detail: { ok, message } }))
}

export default function AppBridge() {
  useEffect(() => {
    if (!isNativeApp()) return
    const offToken = onApp('PushNotifications', 'registration', (t: { value?: string }) => {
      if (!t?.value) return
      fetch('/api/app/push-token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: t.value, platform: appPlatform() }),
      })
        .then(async r => tokenStatus(r.ok, r.ok ? '' : ((await r.json().catch(() => ({})))?.error || `Could not save this phone (${r.status}).`)))
        .catch(() => tokenStatus(false, 'Could not save this phone. Check the internet and reopen the app.'))
    })
    const offError = onApp('PushNotifications', 'registrationError', (e: { error?: string }) => {
      tokenStatus(false, `This phone could not register for alerts${e?.error ? `: ${e.error}` : ''}.`)
    })
    const offTap = onApp('PushNotifications', 'pushNotificationActionPerformed', (a: { notification?: { data?: { url?: string } } }) => {
      const url = a?.notification?.data?.url
      if (!url) return
      if (url.startsWith('/')) window.location.href = url
      else if (APP_HOSTS.test(url)) window.location.href = url
    })
    // Phones that already allowed alerts refresh their token on each start.
    registerIfAllowed()
    return () => { offToken(); offError(); offTap() }
  }, [])
  return null
}
