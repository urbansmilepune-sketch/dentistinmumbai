'use client'

// True inside the DentistIn for Dentists store app (1 Dec 2026). The app
// adds "DentistInApp" to its user agent (mobile/capacitor.config.json).
// Google blocks its sign-in inside app web views, so the app hides the
// Google and Apple buttons and dentists use the email code or password.

import { useEffect, useState } from 'react'

export function isInApp(): boolean {
  return typeof navigator !== 'undefined' && /DentistInApp\//.test(navigator.userAgent)
}

/** false on the server and first render, then the real value. */
export function useInApp(): boolean {
  const [inApp, setInApp] = useState(false)
  useEffect(() => { setInApp(isInApp()) }, [])
  return inApp
}
