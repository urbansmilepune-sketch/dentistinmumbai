'use client'

// Heartbeat for the CEO admin (9 Dec 2026): tells /api/me/ping which page a
// signed-in dentist opened, and adds 60 seconds every minute while the tab is
// visible. Renders nothing; failures are ignored.

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { isNationalHost } from '@/config/cities'

const EVERY_MS = 60_000

function send(body: Record<string, unknown>) {
  fetch('/api/me/ping', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {})
}

export default function PresencePing({ surface }: { surface: 'clinic' | 'india' }) {
  const pathname = usePathname()
  const pathRef = useRef(pathname)
  pathRef.current = pathname
  // India site: only signed-in dentists on dentistinindia.in, checked once
  // from the local session so anonymous visitors never ping.
  const [on, setOn] = useState(surface === 'clinic')
  useEffect(() => {
    if (surface !== 'india' || !isNationalHost(window.location.hostname)) return
    createClient().auth.getSession().then(({ data }) => setOn(!!data.session)).catch(() => {})
  }, [surface])

  useEffect(() => {
    if (!on || !pathname) return
    send({ surface, path: pathname, newPage: true, seconds: 0 })
  }, [on, surface, pathname])

  useEffect(() => {
    if (!on) return
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') send({ surface, path: pathRef.current, seconds: 60 })
    }, EVERY_MS)
    return () => clearInterval(t)
  }, [on, surface])

  return null
}
