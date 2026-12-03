'use client'

// Buttons on /consultants/requests. Consultant: Accept / Suggest another day
// / Can't this time (the same as the WhatsApp buttons). GP: confirm the
// suggested day, cancel, and the private after-visit rating.
//
// Fees (3 Dec 2026): when the GP negotiates, the consultant accepts what they
// asked or offers a new price (fixed ₹ or % per treatment, visit charge).
// The GP then accepts the new price, negotiates again (up to 3 rounds) or
// cancels.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MAX_ROUNDS, feeLabel, hasAsk, inr, linesTotal, type FeeLine } from '@/lib/consultantFees'

export interface FeeState {
  status: 'listed' | 'gp_asked' | 'consultant_offered' | 'agreed' | null
  lines: FeeLine[]
  visitCharge: number | null
  visitAsk: number | null
  round: number
}

interface Props {
  id: string
  side: 'consultant' | 'gp'
  status: string
  suggestedDay: string | null
  rating: string | null
  fee?: FeeState
  otherName?: string
}

const mid = (l: FeeLine, a: number, b: number) => l.type === 'percent' ? Math.round((a + b) / 2) : Math.round((a + b) / 2 / 100) * 100
const field: React.CSSProperties = { width: '100%', minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 10px', fontSize: 16, fontFamily: 'var(--font-body)', marginTop: 4 }

/** New price (consultant) or new ask (GP): one amount per treatment and the visit charge. */
function PriceForm({ fee, by, busy, onSend, onBack }: { fee: FeeState; by: 'consultant' | 'gp'; busy: boolean; onSend: (body: Record<string, unknown>) => void; onBack: () => void }) {
  const priced = fee.lines.filter(l => l.amount != null)
  const start = (l: FeeLine) => {
    const theirs = l.amount as number, asked = l.ask ?? theirs
    return String(by === 'consultant' ? mid(l, asked, theirs) : asked)
  }
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(priced.map(l => [l.name, start(l)])))
  const [visit, setVisit] = useState(fee.visitCharge == null ? '' : String(by === 'consultant' ? Math.round(((fee.visitAsk ?? fee.visitCharge) + fee.visitCharge) / 2 / 100) * 100 : (fee.visitAsk ?? fee.visitCharge)))
  const [note, setNote] = useState('')
  const num = (v: string) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0 }
  const next = fee.lines.map(l => ({ ...l, amount: l.amount == null ? null : num(vals[l.name] ?? '') }))
  const visitN = fee.visitCharge == null ? null : num(visit)
  const total = linesTotal(next, l => l.amount, visitN)
  const meet = () => {
    setVals(Object.fromEntries(priced.map(l => [l.name, String(mid(l, l.ask ?? (l.amount as number), l.amount as number))])))
    if (fee.visitCharge != null) setVisit(String(Math.round(((fee.visitAsk ?? fee.visitCharge) + fee.visitCharge) / 2 / 100) * 100))
  }
  return (
    <form onSubmit={e => { e.preventDefault(); onSend({ lines: priced.map(l => ({ name: l.name, amount: num(vals[l.name] ?? '') })), visit: visitN, note }) }}
      style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#F8FAFC', borderRadius: 12, padding: 12 }}>
      {priced.map(l => (
        <label key={l.name} style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>
          {l.qty} × {l.name} <span style={{ fontWeight: 500 }}>· {by === 'consultant' ? `your fee ${feeLabel(l)}, they ask ${feeLabel(l, l.ask ?? l.amount)}` : `their price ${feeLabel(l)}`}</span>
          <input inputMode="numeric" aria-label={`${by === 'consultant' ? 'New price' : 'Fee you would like'} for ${l.name} (${l.type === 'percent' ? '%' : '₹'})`} value={vals[l.name] ?? ''}
            onChange={e => setVals(v => ({ ...v, [l.name]: e.target.value.replace(/[^\d]/g, '').slice(0, l.type === 'percent' ? 3 : 6) }))} style={field} />
        </label>
      ))}
      {fee.visitCharge != null && (
        <label style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Visit charge (₹) <span style={{ fontWeight: 500 }}>· {by === 'consultant' ? `yours ${inr(fee.visitCharge)}, they ask ${fee.visitAsk ? inr(fee.visitAsk) : 'to waive'}` : `their price ${inr(fee.visitCharge)}`}</span>
          <input inputMode="numeric" value={visit} onChange={e => setVisit(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} style={field} />
        </label>
      )}
      <label style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Note (Optional)
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={200} style={field} />
      </label>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15 }}><span>{by === 'consultant' ? 'Your New Price' : "You'd Like"}</span><span>{inr(total)}{hasAsk(next) ? ' + ask' : ''}</span></div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {by === 'consultant' && <button type="button" onClick={meet} style={btn(false)}>Meet in the Middle</button>}
        <button type="submit" disabled={busy} style={btn(true)}>{by === 'consultant' ? 'Send New Price' : 'Send'}</button>
        <button type="button" onClick={onBack} style={btn(false)}>Back</button>
      </div>
    </form>
  )
}

const btn = (primary: boolean): React.CSSProperties => ({ minHeight: 44, padding: '0 14px', borderRadius: 10, border: primary ? 'none' : '1px solid #CBD5E1', background: primary ? '#1D4ED8' : '#fff', color: primary ? '#fff' : '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' })

export default function RequestActions({ id, side, status, suggestedDay, rating, fee, otherName = 'They' }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [askDay, setAskDay] = useState(false)
  const [day, setDay] = useState('')
  const [rated, setRated] = useState(rating)
  const [pricing, setPricing] = useState(false)

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (busy) return
    setBusy(true); setErr(null)
    try {
      const res = await fetch(`/api/consultants/requests/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not save. Please try again.'); return }
      setMsg(j.message || 'Saved.')
      setPricing(false)
      if (action === 'rate') setRated(String(extra.rating))
      else router.refresh()
    } catch {
      setErr('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap' }
  let body: React.ReactNode = null

  const lines = fee?.lines || []
  const askTotal = linesTotal(lines, l => l.ask ?? l.amount, fee?.visitAsk ?? fee?.visitCharge ?? null)
  const priceTotal = linesTotal(lines, l => l.amount, fee?.visitCharge ?? null)
  const plus = hasAsk(lines) ? ' + ask' : ''

  if (fee && pricing && status === 'sent') {
    body = <PriceForm fee={fee} by={side} busy={busy} onSend={b => act(side === 'consultant' ? 'counter' : 'negotiate', b)} onBack={() => setPricing(false)} />
  } else if (side === 'consultant' && status === 'sent' && fee?.status === 'consultant_offered') {
    body = <p style={{ margin: 0, fontSize: 13.5, color: '#78350F' }}>You offered {inr(priceTotal)}{plus}. Waiting for {otherName} to accept or negotiate.</p>
  } else if (side === 'consultant' && status === 'sent' && fee?.status === 'gp_asked' && !askDay) {
    body = (
      <div style={row}>
        <button type="button" disabled={busy} onClick={() => act('accept')} style={btn(true)}>Accept {inr(askTotal)}{plus}</button>
        <button type="button" disabled={busy} onClick={() => setPricing(true)} style={btn(false)}>Offer New Price</button>
        <button type="button" disabled={busy} onClick={() => setAskDay(true)} style={btn(false)}>Suggest Another Day</button>
        <button type="button" disabled={busy} onClick={() => act('decline')} style={btn(false)}>Can&apos;t this time</button>
      </div>
    )
  } else if (side === 'gp' && status === 'sent' && fee?.status === 'consultant_offered') {
    const more = fee.round < MAX_ROUNDS
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {!more && <span style={{ fontSize: 13, color: '#78350F' }}>That&apos;s {MAX_ROUNDS} rounds. Accept the price, or call to settle it.</span>}
        <div style={row}>
          <button type="button" disabled={busy} onClick={() => act('accept_price')} style={btn(true)}>Accept {inr(priceTotal)}{plus}</button>
          {more && <button type="button" disabled={busy} onClick={() => setPricing(true)} style={btn(false)}>Negotiate Again</button>}
          <button type="button" disabled={busy} onClick={() => act('cancel')} style={btn(false)}>Cancel Request</button>
        </div>
      </div>
    )
  } else if (side === 'consultant' && status === 'sent') {
    body = askDay ? (
      <form onSubmit={e => { e.preventDefault(); act('other_day', { day }) }} style={row}>
        <input aria-label="Day and time that works" value={day} onChange={e => setDay(e.target.value)} required maxLength={80} placeholder="Sat 5 Dec, 11 AM to 3 PM"
          style={{ flex: '1 1 200px', minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 16, fontFamily: 'var(--font-body)' }} />
        <button type="submit" disabled={busy} style={btn(true)}>Send</button>
        <button type="button" onClick={() => setAskDay(false)} style={btn(false)}>Back</button>
      </form>
    ) : (
      <div style={row}>
        <button type="button" disabled={busy} onClick={() => act('accept')} style={btn(true)}>Accept</button>
        <button type="button" disabled={busy} onClick={() => setAskDay(true)} style={btn(false)}>Suggest Another Day</button>
        <button type="button" disabled={busy} onClick={() => act('decline')} style={btn(false)}>Can&apos;t this time</button>
      </div>
    )
  } else if (side === 'gp' && status === 'other_day' && suggestedDay) {
    body = (
      <div style={row}>
        <button type="button" disabled={busy} onClick={() => act('accept_suggested')} style={btn(true)}>Confirm {suggestedDay}</button>
        <button type="button" disabled={busy} onClick={() => act('cancel')} style={btn(false)}>Cancel Request</button>
      </div>
    )
  } else if (side === 'gp' && status === 'accepted') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, color: '#64748B' }}>After the visit: how did it go? Private, only DentistIn sees it.</span>
        <div style={row}>
          {[['good', 'Good'], ['okay', 'Okay'], ['problem', 'Problem']].map(([v, l]) => (
            <button key={v} type="button" disabled={busy} aria-pressed={rated === v} onClick={() => act('rate', { rating: v })}
              style={{ ...btn(false), ...(rated === v ? { background: '#E6F6F4', borderColor: '#0F766E', color: '#0F766E' } : {}) }}>{l}</button>
          ))}
          <button type="button" disabled={busy} onClick={() => act('cancel')} style={{ ...btn(false), color: '#991B1B' }}>Cancel Visit</button>
        </div>
      </div>
    )
  } else if (side === 'gp' && (status === 'sent' || status === 'other_day')) {
    body = <div style={row}><button type="button" disabled={busy} onClick={() => act('cancel')} style={btn(false)}>Cancel Request</button></div>
  }
  if (!body && !msg && !err) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {body}
      {msg && <p style={{ margin: 0, fontSize: 13.5, color: '#166534' }}>{msg}</p>}
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B' }}>{err}</p>}
    </div>
  )
}
