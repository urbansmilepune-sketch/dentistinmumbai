'use client'

// Case Night card (6 Dec 2026, round 2): countdown to the weekly case
// discussion, Remind Me, and a LIVE state while it runs. Used on home and
// on /case-night. See src/lib/caseNights.ts.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Avatar from '@/components/national/home/Avatar'
import type { CaseNight } from '@/lib/caseNights'

function left(ms: number): string {
  if (ms <= 0) return 'now'
  const m = Math.floor(ms / 60000)
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60
  if (d >= 1) return `${d} day${d === 1 ? '' : 's'} ${h} h`
  if (h >= 1) return `${h} h ${mm} min`
  const s = Math.max(0, Math.floor((ms % 60000) / 1000))
  return `${mm} min ${String(s).padStart(2, '0')} s`
}

function when(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })} · ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase()}`
}

export default function CaseNightCard({ night, signedIn = true, big = false }: { night: CaseNight; signedIn?: boolean; big?: boolean }) {
  const [now, setNow] = useState<number | null>(null)
  const [rsvp, setRsvp] = useState(night.viewerRsvp)
  const [count, setCount] = useState(night.rsvps)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const t = setInterval(tick, 1000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [])
  const start = Date.parse(night.startsAt)
  const end = start + night.minutes * 60000
  const state = now === null ? 'upcoming' : now < start ? 'upcoming' : now < end ? 'live' : 'ended'

  async function toggle() {
    if (busy) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/case-night/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nightId: night.id, on: !rsvp }) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setErr(d.error || 'Could not save. Please try again.')
      else { setCount(c => c + (rsvp ? -1 : 1)); setRsvp(!rsvp) }
    } catch { setErr('Network error. Please try again.') }
    setBusy(false)
  }

  const live = state === 'live'
  return (
    <section style={{ borderRadius: 14, padding: big ? 20 : 16, display: 'flex', flexDirection: 'column', gap: 12, color: '#fff',
      background: live ? 'linear-gradient(160deg, #B91C1C 0%, #7F1D1D 100%)' : 'linear-gradient(160deg, #1E1B4B 0%, #312E81 100%)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', background: live ? '#fff' : 'rgba(255,255,255,0.15)', color: live ? '#B91C1C' : '#E0E7FF', borderRadius: 999, padding: '3px 10px' }}>
          {live ? '● Live Now' : state === 'ended' ? 'Just Ended' : 'Case Night'}
        </span>
        <span style={{ fontSize: 13, color: '#E0E7FF' }}>{when(night.startsAt)} · {night.minutes} min</span>
      </div>
      <div>
        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: big ? 22 : 17, lineHeight: 1.3 }}>{night.caseTitle}</div>
        {night.teaser && <p style={{ margin: '6px 0 0', fontSize: 13.5, color: '#E0E7FF', lineHeight: 1.5 }}>{night.teaser}</p>}
      </div>
      <Link href={`/professional/${night.host.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fff', textDecoration: 'none' }}>
        <Avatar name={night.host.name} photo={night.host.photo} size={36} />
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>Hosted by {night.host.name}</span>
          {night.host.line && <span style={{ display: 'block', fontSize: 12.5, color: '#C7D2FE' }}>{night.host.line}</span>}
        </span>
      </Link>
      {night.note && <p style={{ margin: 0, fontSize: 13, color: '#E0E7FF', lineHeight: 1.5 }}>{night.note}</p>}
      {state === 'upcoming' && now !== null && (
        <div style={{ fontSize: 13.5, color: '#E0E7FF' }}>Starts in <strong style={{ color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{left(start - now)}</strong>{count > 0 ? ` · ${count} dentist${count === 1 ? '' : 's'} coming` : ''}</div>
      )}
      {live && <div style={{ fontSize: 13.5, color: '#FEE2E2' }}>Everyone is in the case replies right now. Ask, suggest, learn.</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Link href={night.caseHref} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 16px', borderRadius: 10, background: '#fff', color: live ? '#B91C1C' : '#312E81', fontWeight: 800, fontSize: 14.5, textDecoration: 'none' }}>
          {live ? 'Join Live Now' : state === 'ended' ? 'Read the Discussion' : 'Open the Case'}
        </Link>
        {state === 'upcoming' && signedIn && (
          <button type="button" onClick={toggle} disabled={busy} style={{ minHeight: 44, padding: '0 16px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.5)', background: rsvp ? 'rgba(255,255,255,0.18)' : 'transparent', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
            {rsvp ? '✓ I Will Be There' : '🔔 Remind Me'}
          </button>
        )}
        {!big && <Link href="/case-night" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 6px', color: '#E0E7FF', fontWeight: 700, fontSize: 13.5, textDecoration: 'none' }}>About Case Night</Link>}
      </div>
      {err && <div role="alert" style={{ fontSize: 13, color: '#FECACA' }}>{err}</div>}
    </section>
  )
}
