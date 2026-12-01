'use client'

// Consultant setup form: specialty, visit days (weekday + area + time),
// referrals at own clinic, pause, one-line note.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CONSULTANT_SPECIALTIES, WEEKDAYS } from '@/lib/consultantSpecialties'

interface Day { weekday: number; area_id: string | null; area_name: string; start_time: string; end_time: string }
interface Props {
  areas: Array<{ id: string; name: string }>
  initial: { specialties: string[]; takes_referrals: boolean; paused: boolean; note: string; days: Day[] }
  saved: boolean
}

const field: React.CSSProperties = { minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 10px', fontSize: 16, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923', minWidth: 0 }
const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }
const h2: React.CSSProperties = { fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, margin: 0 }
const HOURS = Array.from({ length: 31 }, (_, i) => { const m = 7 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}` })
const hourLabel = (t: string) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}${m ? ':30' : ''} ${h < 12 ? 'AM' : 'PM'}` }

export default function SetupForm({ areas, initial, saved }: Props) {
  const router = useRouter()
  const [specs, setSpecs] = useState<string[]>(initial.specialties)
  const [days, setDays] = useState<Day[]>(initial.days.length ? initial.days : [{ weekday: 2, area_id: areas[0]?.id || null, area_name: areas[0]?.name || '', start_time: '16:00', end_time: '20:00' }])
  const [refer, setRefer] = useState(initial.takes_referrals)
  const [paused, setPaused] = useState(initial.paused)
  const [note, setNote] = useState(initial.note)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const toggleSpec = (s: string) => setSpecs(x => x.includes(s) ? x.filter(y => y !== s) : x.length >= 3 ? x : [...x, s])
  const setDay = (i: number, patch: Partial<Day>) => setDays(ds => ds.map((d, j) => j === i ? { ...d, ...patch } : d))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setErr(null); setOk(null)
    try {
      const res = await fetch('/api/consultants/profile', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ specialties: specs, days: days.filter(d => d.area_name.trim()), takes_referrals: refer, paused, note }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not save. Please try again.'); return }
      setOk(j.verified ? 'Saved. GPs near you can now request your visits.' : 'Saved. GPs see your listing once your council number is checked.')
      router.refresh()
    } catch {
      setErr('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const chip = (on: boolean): React.CSSProperties => ({ minHeight: 40, padding: '0 14px', borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)', border: on ? '1px solid #1D4ED8' : '1px solid #CBD5E1', background: on ? '#1D4ED8' : '#fff', color: on ? '#fff' : '#0F1923' })
  const toggle = (label: string, on: boolean, set: (v: boolean) => void, hint?: string) => (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 14.5, cursor: 'pointer' }}>
      <span>{label}{hint && <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{hint}</span>}</span>
      <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#0F766E', flexShrink: 0 }} />
    </label>
  )

  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section style={card}>
        <h2 style={h2}>Specialty</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CONSULTANT_SPECIALTIES.map(s => (
            <button key={s.slug} type="button" aria-pressed={specs.includes(s.slug)} onClick={() => toggleSpec(s.slug)} style={chip(specs.includes(s.slug))}>{s.label}</button>
          ))}
        </div>
      </section>

      <section style={card}>
        <h2 style={h2}>Days and areas you visit</h2>
        <datalist id="area-list">{areas.map(a => <option key={a.id} value={a.name} />)}</datalist>
        {days.map((d, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.8fr) minmax(0, 1.6fr)', gap: 8, paddingBottom: 12, borderBottom: '1px solid #E2E8F0' }}>
            <select aria-label="Day" value={d.weekday} onChange={e => setDay(i, { weekday: Number(e.target.value) })} style={field}>
              {WEEKDAYS.map((w, n) => <option key={w} value={n}>{w}</option>)}
            </select>
            <input aria-label="Area" list="area-list" value={d.area_name} placeholder="Area, e.g. Kothrud"
              onChange={e => { const name = e.target.value; const match = areas.find(a => a.name.toLowerCase() === name.trim().toLowerCase()); setDay(i, { area_name: name, area_id: match?.id || null }) }} style={field} />
            <select aria-label="From" value={d.start_time} onChange={e => setDay(i, { start_time: e.target.value })} style={field}>
              {HOURS.map(h => <option key={h} value={h}>From {hourLabel(h)}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 8 }}>
              <select aria-label="To" value={d.end_time} onChange={e => setDay(i, { end_time: e.target.value })} style={{ ...field, flex: 1 }}>
                {HOURS.map(h => <option key={h} value={h}>To {hourLabel(h)}</option>)}
              </select>
              <button type="button" aria-label="Remove this day" onClick={() => setDays(ds => ds.filter((_, j) => j !== i))} style={{ ...field, cursor: 'pointer', padding: '0 12px' }}>✕</button>
            </div>
          </div>
        ))}
        {days.length < 21 && (
          <button type="button" onClick={() => setDays(ds => [...ds, { ...(ds[ds.length - 1] || { weekday: 2, area_id: null, area_name: '', start_time: '16:00', end_time: '20:00' }), weekday: ((ds[ds.length - 1]?.weekday ?? 1) + 1) % 7 }])}
            style={{ alignSelf: 'flex-start', minHeight: 42, padding: '0 14px', borderRadius: 10, border: '1px dashed #94A3B8', background: '#fff', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
            + Add a day or area
          </button>
        )}
      </section>

      <section style={card}>
        {toggle('Take patients referred to my clinic', refer, setRefer, 'GPs can also send patients to you.')}
        {toggle('Pause new requests', paused, setPaused, 'On leave or full: you are hidden from search.')}
        <div>
          <label htmlFor="cons-note" style={{ fontSize: 13, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }}>One line for GPs (optional)</label>
          <input id="cons-note" value={note} onChange={e => setNote(e.target.value)} maxLength={140} placeholder="Rotary + apex locator carried. Retreatments welcome." style={{ ...field, width: '100%' }} />
        </div>
      </section>

      <button type="submit" disabled={busy} style={{ minHeight: 48, borderRadius: 11, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15.5, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Saving…' : saved ? 'Save changes' : 'List my visit days'}
      </button>
      {err && <p role="alert" style={{ margin: 0, fontSize: 14, color: '#991B1B' }}>{err}</p>}
      {ok && <p style={{ margin: 0, fontSize: 14, background: '#E8F7EE', color: '#166534', borderRadius: 10, padding: 10 }}>{ok}</p>}
    </form>
  )
}
