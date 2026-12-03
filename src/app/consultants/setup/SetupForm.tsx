'use client'

// Consultant setup form: on/off, specialty, visit days (weekday + area +
// time), fees per treatment (fixed ₹ or % of the patient fee), optional visit
// charge, open to negotiation, referrals at own clinic, pause, one-line note.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CONSULTANT_SPECIALTIES, WEEKDAYS } from '@/lib/consultantSpecialties'
import { FEE_UNITS, MAX_FEES, inr, presetsFor, type Fee } from '@/lib/consultantFees'

interface Day { weekday: number; area_id: string | null; area_name: string; start_time: string; end_time: string }
interface Props {
  areas: Array<{ id: string; name: string }>
  initial: { specialties: string[]; takes_referrals: boolean; paused: boolean; note: string; days: Day[]; fees: Fee[]; visit_charge: number | null; open_to_negotiation: boolean; active: boolean }
  saved: boolean
}

type FeeRow = { name: string; type: Fee['type']; amount: string; unit: string }
const toRow = (f: Fee): FeeRow => ({ name: f.name, type: f.type, amount: f.amount == null ? '' : String(f.amount), unit: f.unit })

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
  const [active, setActive] = useState(initial.active)
  const [fees, setFees] = useState<FeeRow[]>((initial.fees.length ? initial.fees : presetsFor(initial.specialties)).map(toRow))
  const [visitOn, setVisitOn] = useState(initial.visit_charge != null)
  const [visit, setVisit] = useState(initial.visit_charge != null ? String(initial.visit_charge) : '500')
  const [openNeg, setOpenNeg] = useState(initial.open_to_negotiation)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const toggleSpec = (s: string) => setSpecs(x => {
    const next = x.includes(s) ? x.filter(y => y !== s) : x.length >= 3 ? x : [...x, s]
    // Starting fees for a newly picked specialty, if none are set yet.
    if (!x.includes(s) && next.includes(s) && !fees.some(f => f.amount)) setFees(presetsFor(next).map(toRow))
    return next
  })
  const setFee = (i: number, patch: Partial<FeeRow>) => setFees(fs => fs.map((f, j) => j === i ? { ...f, ...patch } : f))
  const setDay = (i: number, patch: Partial<Day>) => setDays(ds => ds.map((d, j) => j === i ? { ...d, ...patch } : d))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setErr(null); setOk(null)
    try {
      const res = await fetch('/api/consultants/profile', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          specialties: specs, days: days.filter(d => d.area_name.trim()), takes_referrals: refer, paused, note, active,
          fees: fees.filter(f => f.name.trim()).map(f => ({ ...f, amount: f.amount === '' ? null : Number(f.amount) })),
          visit_charge: visitOn ? Number(visit) || null : null, open_to_negotiation: openNeg,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not save. Please try again.'); return }
      setOk(!active ? 'Saved. You are off: GPs won’t find you, and your details are kept.' : j.verified ? 'Saved. GPs near you can now request your visits.' : 'Saved. GPs see your listing once your council number is checked.')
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
        {toggle('I work as a visiting consultant', active, setActive, active ? 'GP clinics can find you and request visits.' : 'Off. You won’t appear in Find a consultant. Your details are kept.')}
      </section>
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
        <div>
          <h2 style={h2}>Fees per treatment</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748B' }}>What you charge the GP clinic: a fixed fee, or a % of what the clinic charges the patient. Only signed-in dentists see these, never patients. Leave the amount empty for &quot;Ask&quot;.</p>
        </div>
        {fees.map((f, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 12, borderBottom: '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input aria-label="Treatment" value={f.name} onChange={e => setFee(i, { name: e.target.value })} maxLength={60} placeholder="Treatment, e.g. RCT, molar" style={{ ...field, flex: 1 }} />
              <button type="button" aria-label={`Remove ${f.name || 'this fee'}`} onClick={() => setFees(fs => fs.filter((_, j) => j !== i))} style={{ ...field, cursor: 'pointer', padding: '0 12px' }}>✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
              <div style={{ display: 'flex', background: '#F1F5F9', borderRadius: 10, padding: 3, gap: 3 }}>
                {(['fixed', 'percent'] as const).map(t => (
                  <button key={t} type="button" aria-pressed={f.type === t}
                    onClick={() => f.type !== t && setFee(i, { type: t, amount: t === 'percent' ? (f.amount && Number(f.amount) <= 100 ? f.amount : '40') : '' })}
                    style={{ flex: 1, minHeight: 38, border: 'none', borderRadius: 8, background: f.type === t ? '#fff' : 'transparent', boxShadow: f.type === t ? '0 1px 3px rgba(0,0,0,.12)' : 'none', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', color: '#0F1923', fontFamily: 'var(--font-body)' }}>
                    {t === 'fixed' ? '₹ Fixed' : '% of fee'}
                  </button>
                ))}
              </div>
              <input aria-label={f.type === 'percent' ? 'Percentage' : 'Fee from (₹)'} inputMode="numeric" value={f.amount}
                onChange={e => { const v = e.target.value.replace(/[^\d]/g, '').slice(0, 6); setFee(i, { amount: f.type === 'percent' && Number(v) > 100 ? '100' : v }) }}
                placeholder={f.type === 'percent' ? '% e.g. 40' : '₹ Ask'} style={field} />
              {f.type === 'fixed' ? (
                <select aria-label="Charged" value={f.unit} onChange={e => setFee(i, { unit: e.target.value })} style={field}>
                  {FEE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              ) : <span style={{ alignSelf: 'center', fontSize: 12.5, color: '#64748B' }}>of the patient fee</span>}
            </div>
            {f.type === 'percent' && f.amount && (
              <span style={{ fontSize: 12.5, color: '#64748B' }}>Example: clinic charges the patient {inr(10000)} → you get {inr(10000 * Number(f.amount) / 100)}.</span>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {fees.length < MAX_FEES && (
            <button type="button" onClick={() => setFees(fs => [...fs, { name: '', type: 'fixed', amount: '', unit: 'per tooth' }])}
              style={{ minHeight: 42, padding: '0 14px', borderRadius: 10, border: '1px dashed #94A3B8', background: '#fff', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
              + Add a treatment
            </button>
          )}
          {!fees.length && specs.length > 0 && (
            <button type="button" onClick={() => setFees(presetsFor(specs).map(toRow))}
              style={{ minHeight: 42, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
              Start from common treatments
            </button>
          )}
        </div>
        <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {toggle('Add a visit charge', visitOn, setVisitOn, 'Your choice. Added once per trip, whatever is done.')}
          {visitOn && (
            <input aria-label="Visit charge (₹ per trip)" inputMode="numeric" value={visit} onChange={e => setVisit(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} placeholder="₹ per trip, e.g. 500" style={field} />
          )}
        </div>
        <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 12 }}>
          {toggle('Open to negotiation', openNeg, setOpenNeg, 'GPs can accept your fee or negotiate. You then accept or offer a new price.')}
        </div>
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
