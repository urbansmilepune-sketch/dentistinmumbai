'use client'

// Mounted on every page (root layout). In the store app it:
//  - saves this phone's alert token for the signed-in dentist
//  - opens the right page when an alert is tapped
// In a normal browser it renders nothing and does nothing.

import { useEffect } from 'react'
import { appPlatform, isNativeApp, onApp, registerIfAllowed } from '@/lib/appBridge'

const APP_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(dentistinindia\.in|dentistin[a-z]+\.(in|com))(\/|$)/i

export default function AppBridge() {
  useEffect(() => {
    if (!isNativeApp()) return
    const offToken = onApp('PushNotifications', 'registration', (t: { value?: string }) => {
      if (!t?.value) return
      fetch('/api/app/push-token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: t.value, platform: appPlatform() }),
      }).catch(() => {})
    })
    const offTap = onApp('PushNotifications', 'pushNotificationActionPerformed', (a: { notification?: { data?: { url?: string } } }) => {
      const url = a?.notification?.data?.url
      if (!url) return
      if (url.startsWith('/')) window.location.href = url
      else if (APP_HOSTS.test(url)) window.location.href = url
    })
    // Phones that already allowed alerts refresh their token on each start.
    registerIfAllowed()
    return () => { offToken(); offTap() }
  }, [])
  return null
}
