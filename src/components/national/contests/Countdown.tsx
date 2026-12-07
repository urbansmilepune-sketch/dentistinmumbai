'use client'

// Contest countdown (5 Dec 2026): "Likes close in 4d 06h 12m 40s", and
// from month end until the 2nd, 8 PM IST, "January winners announced in".
// Starts empty and fills in after mount so server and browser agree.
import { useEffect, useState } from 'react'

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [
    { n: Math.floor(s / 86400), l: 'days' },
    { n: Math.floor((s % 86400) / 3600), l: 'hrs' },
    { n: Math.floor((s % 3600) / 60), l: 'min' },
    { n: s % 60, l: 'sec' },
  ]
}

export default function Countdown({ label, at, stage = false }: { label: string; at: string; stage?: boolean }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 1000)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [])
  const left = now === null ? null : new Date(at).getTime() - now
  const when = new Date(at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  if (stage) {
    // Big tiles on the deep blue stage band of /contests.
    return (
      <section aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 10 }} aria-live="off">
          {parts(left ?? 0).map(p => (
            <div key={p.l} style={{ background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.22)', borderRadius: 10, padding: '8px 0', width: 70, textAlign: 'center', display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{left === null ? '–' : String(p.n).padStart(2, '0')}</span>
              <span style={{ fontSize: 12, color: '#C4D6EA' }}>{p.l}</span>
            </div>
          ))}
        </div>
        <span style={{ fontSize: 14, color: '#C4D6EA' }}>{left !== null && left <= 0 ? 'Updating…' : `${label} · ${when} India time`}</span>
      </section>
    )
  }
  return (
    <section aria-label={label} style={{ background: '#0B3B63', color: '#fff', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, border: '1px solid #C9A44C' }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: '#E5C36A' }}>{left !== null && left <= 0 ? 'Updating…' : label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, textAlign: 'center' }} aria-live="off">
        {parts(left ?? 0).map(p => (
          <div key={p.l} style={{ background: '#fff', color: '#0B3B63', borderRadius: 10, padding: '8px 0', display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>{left === null ? '–' : (p.l === 'days' ? p.n : String(p.n).padStart(2, '0'))}</span>
            <span style={{ fontSize: 12, color: '#475569' }}>{p.l}</span>
          </div>
        ))}
      </div>
      <span style={{ fontSize: 13, color: '#DCEBFA' }}>{when} India time</span>
    </section>
  )
}
