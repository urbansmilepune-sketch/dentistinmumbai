'use client'

// Orange bar shown on every clinic panel page while the owner admin is inside
// a dentist's panel (see src/lib/adminView.ts). Renders nothing for dentists.
// Also guards saving: in View Only, any write request to our own /api is
// stopped here, and the browser Supabase client refuses writes
// (src/lib/supabase/client.ts). In Edit, each write is recorded in the
// Clinic Access Log.

import { useEffect, useState } from 'react'
import { browserAdminView, type AdminViewPayload } from '@/lib/adminViewToken'

const C = { orange: '#EF8232', navy: '#0F172A', white: '#fff' }
const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
// Requests that are part of the admin view itself, or harmless reads by POST.
const ALWAYS_ALLOWED = ['/api/admin-view/', '/api/me/ping', '/api/analytics/dashboard-activity']

let guardInstalled = false
function installFetchGuard() {
  if (guardInstalled || typeof window === 'undefined') return
  guardInstalled = true
  const original = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const view = browserAdminView()
    if (!view) return original(input, init)
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
    let path = ''
    try {
      const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href)
      if (u.origin === window.location.origin) path = u.pathname
    } catch {}
    if (!WRITE.has(method) || !path.startsWith('/api/') || ALWAYS_ALLOWED.some(p => path.startsWith(p))) {
      return original(input, init)
    }
    if (view.m === 'view') {
      window.dispatchEvent(new CustomEvent('admin-view-blocked'))
      return new Response(JSON.stringify({ error: 'View Only: switch to Edit in the orange bar to save.' }), {
        status: 403, headers: { 'Content-Type': 'application/json' },
      })
    }
    const res = await original(input, init)
    if (res.ok) logAdminSave(`${method} ${path}`)
    return res
  }
}

export function logAdminSave(detail: string) {
  try {
    void fetch('/api/admin-view/event', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'save', detail }), keepalive: true,
    })
  } catch {}
}

export default function AdminViewBar() {
  const [view, setView] = useState<AdminViewPayload | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    const v = browserAdminView()
    setView(v)
    if (!v) return
    installFetchGuard()
    const tick = setInterval(() => setNow(Date.now()), 15000)
    const onBlocked = () => { setFlash(true); setTimeout(() => setFlash(false), 2500) }
    window.addEventListener('admin-view-blocked', onBlocked)
    return () => { clearInterval(tick); window.removeEventListener('admin-view-blocked', onBlocked) }
  }, [])

  useEffect(() => {
    if (view && now >= view.exp) window.location.href = '/api/admin-view/exit?why=time'
  }, [view, now])

  if (!view) return null
  const minsLeft = Math.max(0, Math.ceil((view.exp - now) / 60000))

  async function switchMode() {
    if (!view || busy) return
    const to = view.m === 'view' ? 'edit' : 'view'
    if (to === 'edit' && !window.confirm(`Switch to Edit? You will be able to change ${view.n}'s data. Every change is recorded.`)) return
    setBusy(true)
    const r = await fetch('/api/admin-view/event', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'mode', mode: to }),
    }).catch(() => null)
    setBusy(false)
    if (r?.ok) window.location.reload()
  }

  const btn: React.CSSProperties = { height: 34, padding: '0 14px', borderRadius: 8, border: 'none', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }
  return (
    <>
      <div role="status" style={{
        position: 'relative', zIndex: 100000, background: C.orange, color: C.white,
        display: 'flex', alignItems: 'center', gap: 12, padding: '8px 16px', height: 52, overflow: 'auto', boxSizing: 'border-box',
        fontSize: 13, flexWrap: 'wrap', boxShadow: '0 2px 8px rgba(15,23,42,.2)',
      }}>
        <b style={{ fontSize: 14, letterSpacing: 0.3 }}>ADMIN VIEW</b>
        <span style={{ flex: '1 1 240px', minWidth: 0 }}>
          {view.n}&apos;s clinic panel · <b>{view.m === 'view' ? 'View Only' : 'Edit'}</b>
          {view.r ? ` · Reason: ${view.r}` : ''} · {minsLeft} min left · Messages off
          {flash && <b style={{ marginLeft: 8, background: C.navy, padding: '2px 8px', borderRadius: 6 }}>Not saved: View Only</b>}
        </span>
        <button type="button" onClick={switchMode} disabled={busy} style={{ ...btn, background: C.white, color: C.navy }}>
          {view.m === 'view' ? 'Switch To Edit' : 'Switch To View Only'}
        </button>
        <a href="/api/admin-view/exit" style={{ ...btn, background: C.navy, color: C.white, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Exit</a>
      </div>
    </>
  )
}
