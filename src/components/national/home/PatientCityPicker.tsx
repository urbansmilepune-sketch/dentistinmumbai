'use client'

// "Looking for a Dentist?" box on the signed-out dentistinindia.in home
// (Ashish, 16 Dec 2026, first-visit review; was a top strip until the same
// day's tidy-up). Shows the four busiest cities as buttons and a search
// field that opens a
// city picker: a search box ("Type or choose your city") over the cities
// that have dentists now, with real counts. Typing a city with no dentists
// yet shows "Coming soon" and the nearest city that has dentists.
// Patients never book here: every row goes to that city's own site.

import { useEffect, useMemo, useRef, useState } from 'react'

export interface PickerCity {
  slug: string
  name: string
  domain: string
  count: number
  lat: number
  lng: number
}

const INK = '#0F172A'
const BLUE = '#1877F2'
const LINK = '#0F5FCC'

// Straight-line distance in km, good enough to name "the nearest open city".
function km(a: PickerCity, b: PickerCity): number {
  const r = Math.PI / 180
  const dLat = (b.lat - a.lat) * r
  const dLng = (b.lng - a.lng) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

const row: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 50, padding: '0 16px',
  border: '1.5px solid #E2E8F0', borderRadius: 14, textDecoration: 'none', color: INK, background: '#fff',
}

export default function PatientCityPicker({ cities }: { cities: PickerCity[] }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const live = useMemo(() => cities.filter(c => c.count > 0).sort((a, b) => b.count - a.count), [cities])

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    inputRef.current?.focus()
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev }
  }, [open])

  const term = q.trim().toLowerCase()
  const matches = term ? cities.filter(c => c.name.toLowerCase().includes(term)).sort((a, b) => b.count - a.count) : []
  const nearestLive = (c: PickerCity) => live.reduce<PickerCity | null>((best, x) => (!best || km(c, x) < km(c, best) ? x : best), null)

  return (
    <>
      <div className="pcp-box">
        <style>{`
          .pcp-box{background:#FDEBDD;border-radius:20px;padding:28px 30px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);gap:28px;align-items:center}
          @media (max-width:860px){.pcp-box{grid-template-columns:1fr;gap:14px;padding:20px 18px}}
        `}</style>
        <div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 26, fontWeight: 800, lineHeight: 1.2, color: INK }}>Looking for a Dentist?</h2>
          <p style={{ margin: '6px 0 0', fontSize: 16, color: '#334155', lineHeight: 1.5 }}>Choose your city. Fees and timings shown, free to book.</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '0 16px', borderRadius: 12, background: '#fff', border: '1.5px solid #CBD5E1', color: '#64748B', fontSize: 16, cursor: 'pointer', fontFamily: 'var(--font-body)', textAlign: 'left', width: '100%' }}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
            Type or choose your city
          </button>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {live.slice(0, 4).map((c, i) => (
              <a key={c.slug} href={`https://${c.domain}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 16px', borderRadius: 12, background: '#fff', border: '1.5px solid #CBD5E1', color: INK, fontWeight: 700, fontSize: 16, textDecoration: 'none' }}>
                {c.name} <span style={{ fontWeight: 500, color: '#64748B', fontSize: 13 }}>{i === 0 ? `${c.count} dentists` : c.count}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="pcp-title" style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '6vh 12px 12px' }}>
          <div onClick={() => setOpen(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.55)' }} />
          <div style={{ position: 'relative', width: '100%', maxWidth: 460, maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 20, padding: 22, boxShadow: '0 25px 60px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: 10, boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <h2 id="pcp-title" style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 24, fontWeight: 800, lineHeight: 1.2, color: INK }}>Find a Dentist Near You</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} style={{ flex: 'none', width: 44, height: 44, border: 'none', borderRadius: 12, background: '#F1F5F9', color: INK, fontSize: 22, cursor: 'pointer' }}>×</button>
            </div>
            <p style={{ margin: 0, fontSize: 15, color: '#334155', lineHeight: 1.5 }}>Choose your city. Fees and timings shown, free to book.</p>

            <label htmlFor="pcp-q" style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginTop: 6 }}>Your city</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: `1.5px solid ${BLUE}`, borderRadius: 12, minHeight: 50, padding: '0 14px' }}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
              <input
                id="pcp-q" ref={inputRef} value={q} onChange={e => setQ(e.target.value)}
                placeholder="Type or choose your city" autoComplete="off"
                style={{ border: 0, outline: 0, font: 'inherit', fontSize: 16, flex: 1, minWidth: 0, background: 'transparent', color: INK }}
              />
            </div>

            {term ? (
              matches.length === 0 ? (
                <p style={{ margin: '6px 0 0', fontSize: 14.5, color: '#334155' }}>
                  No city site for &ldquo;{q.trim()}&rdquo; yet. Pick the nearest city from the list.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                  {matches.slice(0, 8).map(c => {
                    if (c.count > 0) {
                      return (
                        <a key={c.slug} href={`https://${c.domain}`} style={row}>
                          <span style={{ fontSize: 17, fontWeight: 700 }}>{c.name}</span>
                          <span style={{ fontSize: 14, color: '#475569' }}>{c.count} dentist{c.count === 1 ? '' : 's'} ›</span>
                        </a>
                      )
                    }
                    const near = nearestLive(c)
                    return (
                      <div key={c.slug} style={{ ...row, flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', gap: 4, padding: '12px 16px' }}>
                        <a href={`https://${c.domain}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, textDecoration: 'none', color: INK }}>
                          <span style={{ fontSize: 17, fontWeight: 700 }}>{c.name}</span>
                          <span style={{ fontSize: 13, fontWeight: 700, background: '#FDEBDD', color: '#7C3A0A', borderRadius: 999, padding: '3px 10px' }}>Coming soon</span>
                        </a>
                        {near && (
                          <span style={{ fontSize: 14, color: '#334155' }}>
                            Nearest city with dentists: <a href={`https://${near.domain}`} style={{ color: LINK, fontWeight: 700 }}>{near.name} ›</a>
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            ) : (
              <>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#475569', letterSpacing: '0.06em', marginTop: 8 }}>OPEN NOW</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {live.map(c => (
                    <a key={c.slug} href={`https://${c.domain}`} style={row}>
                      <span style={{ fontSize: 17, fontWeight: 700 }}>{c.name}</span>
                      <span style={{ fontSize: 14, color: '#475569' }}>{c.count} dentist{c.count === 1 ? '' : 's'} ›</span>
                    </a>
                  ))}
                </div>
                <div style={{ marginTop: 6, background: '#F1F5F9', borderRadius: 14, padding: '14px 16px', fontSize: 14, color: '#334155', lineHeight: 1.45 }}>
                  <strong style={{ display: 'block', fontSize: 15, color: INK, marginBottom: 2 }}>Your city not here?</strong>
                  Type it above. Dentists are joining in {cities.length - live.length} more cities.
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
