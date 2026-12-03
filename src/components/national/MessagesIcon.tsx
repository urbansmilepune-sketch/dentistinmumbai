'use client'

// Chat icon with the unread count, next to the bell in the dentistinindia.in
// header (private dentist messages, 3 Dec 2026). Hidden for signed-out
// visitors and until MESSAGES_ENABLED is on (the API says enabled: false).

import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function MessagesIcon() {
  const [ready, setReady] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let alive = true
    if (!/sb-[^=]*-auth-token/.test(document.cookie)) return
    const load = () => fetch('/api/messages/unread', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (alive && j?.enabled) { setUnread(j.unread || 0); setReady(true) } })
      .catch(() => {})
    load()
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, 60000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  if (!ready) return null
  return (
    <Link href="/messages" aria-label={unread ? `Messages, ${unread} unread` : 'Messages'}
      style={{ position: 'relative', width: 40, height: 40, borderRadius: 10, border: '1px solid #E2E8F0', background: '#fff', color: '#0F1923', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginRight: 4 }}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
      {unread > 0 && (
        <span style={{ position: 'absolute', top: -6, right: -6, minWidth: 19, height: 19, padding: '0 5px', borderRadius: 99, background: '#DC2626', color: '#fff', fontSize: 11, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff' }}>
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
