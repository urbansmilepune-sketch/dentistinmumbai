'use client'

// Skeleton handoff (23 Dec 2026). The site has no loading.tsx files, so on a
// slow phone a tapped link looked ignored until the next page arrived. This
// listens for taps on internal links and, if the new page hasn't arrived
// within 150 ms, lays a grey "page shape" over the content (below the sticky
// header). When the path changes the skeleton is removed and the new page
// shows. Listens in the capture phase because next/link calls
// preventDefault on its own clicks.
//
// Client-only on purpose: a loading.tsx would make pages stream, which turns
// notFound()/redirect() on public pages (city /cases, old profile slugs) into
// 200 responses, a search-console risk. This changes no server HTML at all.
// Clinic dashboard, admin and patient pages are left out: they load their
// own data on the client and have their own loading text.

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

const SKIP = /^\/(for-dentists|admin|admin-view|patient|api|auth|login|staff-accept)(\/|$)/

const bar = (w: string, h: number, r = 8): React.CSSProperties => ({
  width: w, height: h, borderRadius: r,
  background: 'linear-gradient(90deg,#EEF2F7 25%,#F8FAFC 50%,#EEF2F7 75%)',
  backgroundSize: '200% 100%', animation: 'dn-shimmer 1.2s linear infinite',
})

export default function NavSkeleton() {
  const pathname = usePathname()
  // The path the tap was made on. The skeleton shows only while we're still
  // on it, so it disappears by itself once the new path arrives.
  const [from, setFrom] = useState<string | null>(null)
  const [top, setTop] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      // A button inside a card link (Share, Like, ⋯) handles its own tap.
      const ctl = (e.target as Element).closest('button, input, select, textarea, label, [role="button"]')
      if (ctl && a.contains(ctl)) return
      let url: URL
      try { url = new URL(a.href, location.href) } catch { return }
      if (url.origin !== location.origin) return
      if (url.pathname === location.pathname) return // same page, a hash or a filter change
      if (SKIP.test(url.pathname) || /\.[a-z0-9]{2,5}$/i.test(url.pathname)) return
      if (timer.current) clearTimeout(timer.current)
      if (giveUp.current) clearTimeout(giveUp.current)
      const here = location.pathname
      timer.current = setTimeout(() => {
        if (location.pathname !== here) return // already arrived
        const h = document.querySelector('[data-site-header]')?.getBoundingClientRect()
        setTop(h && h.bottom > 0 && h.bottom < 220 ? Math.round(h.bottom) : 0)
        setFrom(here)
      }, 150)
      // Never leave it up if the navigation fails or is cancelled.
      giveUp.current = setTimeout(() => setFrom(null), 8000)
    }
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      if (timer.current) clearTimeout(timer.current)
      if (giveUp.current) clearTimeout(giveUp.current)
    }
  }, [])

  // Arrived somewhere else: forget the tap, so coming back later can't
  // bring the skeleton back (React's "adjust state during render" pattern).
  if (from && from !== pathname) setFrom(null)
  if (!from || from !== pathname) return null
  return (
    <div data-motion role="status" aria-label="Loading page"
      style={{ position: 'fixed', left: 0, right: 0, bottom: 0, top, zIndex: 90, background: '#F8FAFC', overflow: 'hidden', animation: 'dn-fade .15s ease both' }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={bar('55%', 26)} />
        <div style={bar('100%', 44, 12)} />
        {[0, 1, 2].map(i => (
          <div key={i} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div style={bar('36px', 36, 18)} />
              <div style={bar('45%', 12)} />
            </div>
            <div style={bar('100%', 110, 10)} />
            <div style={bar('80%', 12)} />
          </div>
        ))}
      </div>
    </div>
  )
}
