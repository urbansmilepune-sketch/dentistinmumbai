'use client'

// Case Night banner on the case page itself (6 Dec 2026, round 2). Before
// the night: "Case Night tonight at 9 PM". While live: a red LIVE strip that
// checks the reply count every 20 seconds and offers "N new replies, Show".

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CaseNight } from '@/lib/caseNights'

export default function CaseNightLive({ night, replies }: { night: CaseNight; replies: number }) {
  const router = useRouter()
  const [now, setNow] = useState<number | null>(null)
  const [count, setCount] = useState(replies)
  const [seen, setSeen] = useState(replies)
  const [prev, setPrev] = useState(replies)
  if (replies !== prev) { setPrev(replies); setSeen(replies); setCount(replies) }
  const start = Date.parse(night.startsAt)
  const end = start + night.minutes * 60000
  const live = now !== null && now >= start && now < end

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const t = setInterval(tick, 15000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [])

  useEffect(() => {
    if (!live) return
    let stop = false
    const poll = () => {
      if (document.visibilityState !== 'visible') return
      fetch(`/api/case-night/pulse?case=${night.caseId}`, { cache: 'no-store' }).then(r => r.json()).then(d => { if (!stop && typeof d.count === 'number') setCount(d.count) }).catch(() => {})
    }
    const t = setInterval(poll, 20000)
    return () => { stop = true; clearInterval(t) }
  }, [live, night.caseId])

  if (now === null || now >= end) return null
  const fresh = Math.max(0, count - seen)
  const time = new Date(night.startsAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase()

  if (!live) {
    return (
      <div style={{ background: '#0F172A', color: '#fff', borderRadius: 12, padding: '12px 16px', marginBottom: 16, fontSize: 14, lineHeight: 1.5 }}>
        <b>🌙 Case Night at {time}</b> · {night.host.name} hosts the discussion on this case. Come back then and reply live. <a href="/case-night" style={{ color: '#93C5FD', fontWeight: 700 }}>Remind Me</a>
      </div>
    )
  }
  return (
    <div style={{ position: 'sticky', top: 64, zIndex: 5, background: '#B91C1C', color: '#fff', borderRadius: 12, padding: '10px 16px', marginBottom: 16, fontSize: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontWeight: 800 }}>● LIVE · Case Night</span>
      <span style={{ flex: 1, minWidth: 160 }}>Hosted by {night.host.name}. Ask and answer in the replies below.</span>
      {fresh > 0 && (
        <button type="button" onClick={() => { setSeen(count); router.refresh() }} style={{ border: 'none', borderRadius: 999, background: '#fff', color: '#B91C1C', fontWeight: 800, fontSize: 13, padding: '6px 12px', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
          {fresh} New Repl{fresh === 1 ? 'y' : 'ies'}, Show
        </button>
      )}
    </div>
  )
}
