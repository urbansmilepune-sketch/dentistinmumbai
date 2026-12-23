'use client'

// Interactive dentist list for /pcmc (approved mockup, Ashish, 23 Dec 2026):
// quick filters, "Dentists Near Me" (sort by distance from the visitor), and
// 10 cards at a time. Only the cards on screen are rendered, so the page no
// longer ships all ~100 full cards (it was ~1.5 MB). Every profile is still
// linked from the server-rendered A–Z list further down the page for Google.
//
// The order it receives is the fair order (see fairOrder): fee publishers
// first, then a daily shuffle. Nobody, team accounts included, is pinned.

import { useCallback, useEffect, useMemo, useState } from 'react'
import DentistResultCard, { type ResultDentist } from '@/components/DentistResultCard'
import { NAVY, TEAL, TEAL_SOFT } from '@/app/dentist/[slug]/profileTheme'

export type PcmcDentist = ResultDentist & {
  _open: boolean
  _sunday: boolean
  _mds: boolean
  _lat: number | null
  _lng: number | null
}

type FilterKey = 'open' | 'sun' | 'emi' | 'woman' | 'mds' | 'cheap'

const FILTERS: { key: FilterKey; label: string; test: (d: PcmcDentist) => boolean }[] = [
  { key: 'open', label: 'Open Now', test: d => d._open },
  { key: 'sun', label: 'Open Sunday', test: d => d._sunday },
  { key: 'emi', label: 'EMI', test: d => !!d.emi_available },
  { key: 'woman', label: 'Woman Dentist', test: d => String(d.gender || '').toLowerCase() === 'female' },
  { key: 'mds', label: 'MDS Specialist', test: d => d._mds },
  { key: 'cheap', label: 'Under ₹300', test: d => d.consultation_fee > 0 && d.consultation_fee < 300 },
]

const PAGE = 10
export const NEAR_ME_EVENT = 'pcmc:near-me'
export const OPEN_NOW_EVENT = 'pcmc:open-now'

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (x: number) => (x * Math.PI) / 180
  const dLat = r(bLat - aLat)
  const dLng = r(bLng - aLng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export default function PcmcDentistList({ dentists }: { dentists: PcmcDentist[] }) {
  const [on, setOn] = useState<Record<FilterKey, boolean>>({ open: false, sun: false, emi: false, woman: false, mds: false, cheap: false })
  const [shown, setShown] = useState(PAGE)
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null)
  const [locMsg, setLocMsg] = useState<string | null>(null)

  const scrollToList = () => document.getElementById('pcmc-dentists')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const nearMe = useCallback(() => {
    scrollToList()
    if (!('geolocation' in navigator)) { setLocMsg('Your browser cannot share location. Pick an area below instead.'); return }
    setLocMsg('Finding dentists near you…')
    navigator.geolocation.getCurrentPosition(
      p => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocMsg(null); setShown(PAGE) },
      () => setLocMsg('Location is off, so the list is not sorted by distance. Pick an area below instead.'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }, [])

  const openNow = useCallback(() => {
    scrollToList()
    setOn(s => ({ ...s, open: true }))
    setShown(PAGE)
  }, [])

  useEffect(() => {
    window.addEventListener(NEAR_ME_EVENT, nearMe)
    window.addEventListener(OPEN_NOW_EVENT, openNow)
    return () => {
      window.removeEventListener(NEAR_ME_EVENT, nearMe)
      window.removeEventListener(OPEN_NOW_EVENT, openNow)
    }
  }, [nearMe, openNow])

  const counts = useMemo(() => Object.fromEntries(FILTERS.map(f => [f.key, dentists.filter(f.test).length])) as Record<FilterKey, number>, [dentists])

  const results = useMemo(() => {
    const active = FILTERS.filter(f => on[f.key])
    let rows = dentists.filter(d => active.every(f => f.test(d)))
    if (here) {
      rows = rows
        .map(d => ({ ...d, distance_km: d._lat !== null && d._lng !== null ? km(here.lat, here.lng, d._lat, d._lng) : null }))
        .sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9))
    }
    return rows
  }, [dentists, on, here])

  const activeLabels = FILTERS.filter(f => on[f.key]).map(f => f.label)
  const visible = results.slice(0, shown)
  const left = results.length - visible.length

  return (
    <>
      <div className="pcmc-chips" role="group" aria-label="Filter dentists">
        {FILTERS.map(f => (
          <button
            key={f.key}
            type="button"
            aria-pressed={on[f.key]}
            onClick={() => { setOn(s => ({ ...s, [f.key]: !s[f.key] })); setShown(PAGE) }}
            className={`pcmc-chip${on[f.key] ? ' pcmc-chip-on' : ''}`}
          >
            {f.label} · {counts[f.key]}
          </button>
        ))}
      </div>

      <p style={{ fontSize: 13.5, color: 'var(--muted)', margin: '4px 0 14px' }} aria-live="polite">
        {locMsg ?? (
          <>
            {here ? 'Sorted by distance from you. ' : ''}
            Showing {visible.length} of {results.length}{activeLabels.length ? ` (${activeLabels.join(', ')})` : ''}.
            {!activeLabels.length && !here ? ' Tap a filter to narrow down.' : ''}
          </>
        )}
      </p>

      {results.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: '24px 18px', textAlign: 'center', color: NAVY }}>
          No dentist matches all of these filters.{' '}
          <button type="button" onClick={() => setOn({ open: false, sun: false, emi: false, woman: false, mds: false, cheap: false })} style={{ background: 'none', border: 0, color: TEAL, fontWeight: 700, cursor: 'pointer', fontSize: 15, padding: 0 }}>
            Clear filters
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {visible.map((d, i) => (
            <DentistResultCard key={d.id} dentist={d} highlight={here && i === 0 ? 'closest' : null} />
          ))}
        </div>
      )}

      {left > 0 && (
        <button type="button" className="pcmc-more" onClick={() => setShown(n => n + PAGE)}>
          Show {Math.min(PAGE, left)} More Dentists
        </button>
      )}

      {/* Phone-only bar fixed at the bottom of the screen */}
      <div className="pcmc-bar">
        <button type="button" onClick={nearMe} className="pcmc-bar-btn" style={{ background: TEAL, color: '#fff' }}>Dentists Near Me</button>
        <button type="button" onClick={openNow} className="pcmc-bar-btn" style={{ background: '#EF8232', color: NAVY }}>Open Now</button>
      </div>

      <style>{`
        .pcmc-chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; scrollbar-width: thin; }
        .pcmc-chip {
          flex: none; height: 40px; padding: 0 14px; border-radius: 999px; white-space: nowrap;
          font-family: var(--font-body); font-size: 13px; font-weight: 600; cursor: pointer;
          background: #fff; color: ${NAVY}; border: 1px solid #CBD5E1;
        }
        .pcmc-chip-on { background: ${TEAL}; color: #fff; border-color: ${TEAL}; }
        .pcmc-more {
          width: 100%; margin-top: 16px; height: 48px; border-radius: 12px; cursor: pointer;
          border: 1.5px solid #CBD5E1; background: ${TEAL_SOFT};
          font-family: var(--font-body); font-size: 15px; font-weight: 700; color: ${NAVY};
        }
        .pcmc-bar { display: none; }
        @media (max-width: 767px) {
          .pcmc-bar {
            display: flex; gap: 8px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
            padding: 10px 16px calc(12px + env(safe-area-inset-bottom)); background: #fff;
            border-top: 1px solid #E5E7EB; box-shadow: 0 -4px 12px rgba(15,23,42,0.06);
          }
          .pcmc-page { padding-bottom: 76px; }
        }
        .pcmc-bar-btn {
          flex: 1; height: 48px; border: 0; border-radius: 10px; cursor: pointer;
          font-family: var(--font-body); font-size: 15px; font-weight: 700;
        }
      `}</style>
    </>
  )
}
