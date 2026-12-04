'use client'

// Request form (screen 3 of the approved mockup): visit my clinic or send
// the patient to them, a day, what for, a note and up to 4 X-rays. Patient
// names are refused by the server. On success goes to /consultants/requests.
//
// Fees (3 Dec 2026): the GP picks treatments from the consultant's fee list
// and sees an estimate (fixed ₹, % of their own patient fee, optional visit
// charge). Then "Accept fee" or "Negotiate" (type the fee you'd like). The
// consultant accepts or offers a new price; the visit is confirmed only once
// both agree.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { fmtDate } from '@/lib/consultantSpecialties'
import { feeLabel, feeUnitLabel, hasAsk, inr, lineCost, linesTotal, type Fee, type FeeLine } from '@/lib/consultantFees'

interface Slot { date: string; window: string; area: string }
interface Props { consultantId: string; consultantName: string; takesReferrals: boolean; canVisit: boolean; slots: Slot[]; clinicLabel: string; fees: Fee[]; visitCharge: number | null; openToNegotiation: boolean }

const input: React.CSSProperties = { width: '100%', minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '10px 12px', fontSize: 16, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }
const label: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }

const digits = (v: string, max: number) => { const n = parseInt(v.replace(/[^\d]/g, ''), 10); return Number.isFinite(n) ? Math.min(n, max) : null }
const defaultAsk = (f: Fee) => f.amount == null ? null : f.type === 'percent' ? Math.max(1, f.amount - 5) : Math.round(f.amount * 0.85 / 100) * 100

export default function RequestForm({ consultantId, consultantName, takesReferrals, canVisit, slots, clinicLabel, fees, visitCharge, openToNegotiation }: Props) {
  const router = useRouter()
  const [mode, setMode] = useState<'visit' | 'send'>(canVisit ? 'visit' : 'send')
  const [pick, setPick] = useState<number>(slots.length ? 0 : -1)   // -1 = another day
  const [otherDay, setOtherDay] = useState('')
  const [procedures, setProcedures] = useState('')
  const [note, setNote] = useState('')
  const [xrays, setXrays] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [qty, setQty] = useState<Record<string, number>>({})
  const [patFee, setPatFee] = useState<Record<string, string>>({})
  const [negotiate, setNegotiate] = useState(false)
  const [ask, setAsk] = useState<Record<string, string>>({})
  const [visitAsk, setVisitAsk] = useState(visitCharge != null ? String(visitCharge) : '')
  const [offerNote, setOfferNote] = useState('')

  const lines: FeeLine[] = fees.filter(f => (qty[f.name] || 0) > 0).map(f => ({
    ...f, qty: qty[f.name], patient_fee: f.type === 'percent' ? digits(patFee[f.name] || '', 1000000) : null,
    ask: f.amount == null ? null : (ask[f.name] != null ? digits(ask[f.name], f.type === 'percent' ? 100 : 500000) : defaultAsk(f)),
  }))
  const canNegotiate = openToNegotiation && lines.some(l => l.amount != null)
  const asking = negotiate && canNegotiate
  const visitAskN = visitCharge == null ? null : digits(visitAsk, 50000)
  const listed = linesTotal(lines, l => l.amount, visitCharge)
  const asked = linesTotal(lines, l => l.ask ?? l.amount, visitAskN)
  const plusAsk = hasAsk(lines) ? ' + ask' : ''

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 4 - xrays.length)
    e.target.value = ''
    if (!files.length) return
    setUploading(true); setErr(null)
    for (const f of files) {
      const fd = new FormData(); fd.append('file', f)
      const res = await fetch('/api/consultants/upload', { method: 'POST', body: fd }).catch(() => null)
      const j = res ? await res.json().catch(() => ({})) : {}
      if (!res?.ok || !j?.url) { setErr(j?.error || 'Upload failed. Please try again.'); break }
      setXrays(x => [...x, j.url])
    }
    setUploading(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || uploading) return
    const slot = mode === 'visit' && pick >= 0 ? slots[pick] : null
    if (mode === 'visit' && !slot && !otherDay.trim()) { setErr('Pick a day, or write the day that suits you.'); return }
    if (!lines.length && procedures.trim().length < 3) { setErr('Pick a treatment, or write what the visit is for.'); return }
    if (lines.some(l => l.type === 'percent' && l.amount != null && !l.patient_fee)) { setErr('For a % fee, type what you charge the patient.'); return }
    setBusy(true); setErr(null)
    try {
      const res = await fetch('/api/consultants/requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultant_id: consultantId, mode, procedures, note, xray_urls: xrays,
          visit_date: slot?.date || null,
          time_window: slot ? slot.window : (otherDay.trim() || null),
          fee_lines: lines.map(l => ({ name: l.name, qty: l.qty, patient_fee: l.patient_fee, ask: l.ask })),
          negotiate: asking, visit_ask: asking ? visitAskN : null, offer_note: asking ? offerNote : '',
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not send. Please try again.'); setBusy(false); return }
      router.push(`/consultants/requests?sent=${j.id}`)
    } catch {
      setErr('Network error. Please try again.'); setBusy(false)
    }
  }

  const seg = (on: boolean): React.CSSProperties => ({ flex: 1, minHeight: 42, border: 'none', borderRadius: 9, background: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 3px rgba(0,0,0,.12)' : 'none', fontWeight: 600, fontSize: 14, cursor: 'pointer', color: '#0F1923', fontFamily: 'var(--font-body)' })
  const slotBtn = (on: boolean): React.CSSProperties => ({ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', width: '100%', minHeight: 46, padding: '8px 12px', borderRadius: 10, border: on ? '1.5px solid #1D4ED8' : '1px solid #CBD5E1', background: on ? '#EFF6FF' : '#fff', color: '#0F1923', fontSize: 14, cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body)' })

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {canVisit && takesReferrals && (
        <div style={{ display: 'flex', background: '#F1F5F9', borderRadius: 11, padding: 3, gap: 3 }}>
          <button type="button" style={seg(mode === 'visit')} aria-pressed={mode === 'visit'} onClick={() => setMode('visit')}>Visit My Clinic</button>
          <button type="button" style={seg(mode === 'send')} aria-pressed={mode === 'send'} onClick={() => setMode('send')}>Send Patient to Them</button>
        </div>
      )}

      {mode === 'visit' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={label}>Their next visits{clinicLabel ? ` (to ${clinicLabel})` : ''}</span>
          {slots.map((s, i) => (
            <button key={s.date} type="button" style={slotBtn(pick === i)} aria-pressed={pick === i} onClick={() => setPick(i)}>
              <span><b>{fmtDate(s.date)}</b> · {s.window}</span><span style={{ fontSize: 12.5, color: '#64748B' }}>{s.area}</span>
            </button>
          ))}
          <button type="button" style={slotBtn(pick === -1)} aria-pressed={pick === -1} onClick={() => setPick(-1)}>
            <span><b>Another Day</b></span><span style={{ fontSize: 12.5, color: '#64748B' }}>they reply on WhatsApp</span>
          </button>
          {pick === -1 && (
            <input aria-label="Day that suits you" value={otherDay} onChange={e => setOtherDay(e.target.value)} maxLength={80} placeholder="e.g. Any evening next week" style={input} />
          )}
        </div>
      ) : (
        <div>
          <label htmlFor="req-when" style={label}>When (optional)</label>
          <input id="req-when" value={otherDay} onChange={e => setOtherDay(e.target.value)} maxLength={80} placeholder="e.g. This Saturday morning" style={input} />
          <p style={{ fontSize: 12.5, color: '#64748B', margin: '6px 0 0' }}>{consultantName} confirms a time with you. Give the patient their clinic address after they accept.</p>
        </div>
      )}

      {fees.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0, border: '1px solid #E2E8F0', borderRadius: 12, padding: '4px 12px' }}>
          <span style={{ ...label, margin: '8px 0 2px' }}>Treatments (from {consultantName}&apos;s fees)</span>
          {fees.map(f => {
            const q = qty[f.name] || 0
            const stepBtn: React.CSSProperties = { width: 36, height: 36, borderRadius: 9, border: '1px solid #CBD5E1', background: '#fff', fontSize: 18, cursor: 'pointer', color: '#0F1923' }
            return (
              <div key={f.name} style={{ padding: '8px 0', borderTop: '1px solid #F1F5F9', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{f.name}<span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{feeLabel(f)}{f.amount != null ? ` ${feeUnitLabel(f)}` : ''}</span></span>
                  <button type="button" aria-label={`Fewer ${f.name}`} style={stepBtn} onClick={() => setQty(x => ({ ...x, [f.name]: Math.max(0, q - 1) }))}>−</button>
                  <b style={{ minWidth: 18, textAlign: 'center' }}>{q}</b>
                  <button type="button" aria-label={`More ${f.name}`} style={stepBtn} onClick={() => setQty(x => ({ ...x, [f.name]: Math.min(20, q + 1) }))}>+</button>
                </div>
                {q > 0 && (f.type === 'percent' || (asking && f.amount != null)) && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {f.type === 'percent' && (
                      <label style={{ ...label, flex: 1, margin: 0 }}>Your fee to the patient (₹ each)
                        <input inputMode="numeric" value={patFee[f.name] || ''} onChange={e => setPatFee(x => ({ ...x, [f.name]: e.target.value.replace(/[^\d]/g, '').slice(0, 7) }))} placeholder="e.g. 8000" style={{ ...input, marginTop: 4 }} />
                      </label>
                    )}
                    {asking && f.amount != null && (
                      <label style={{ ...label, flex: 1, margin: 0 }}>Fee you&apos;d like ({f.type === 'percent' ? '%' : '₹'})
                        <input inputMode="numeric" value={ask[f.name] ?? String(defaultAsk(f) ?? '')} onChange={e => setAsk(x => ({ ...x, [f.name]: e.target.value.replace(/[^\d]/g, '').slice(0, 6) }))} style={{ ...input, marginTop: 4 }} />
                      </label>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {lines.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {openToNegotiation ? (
            <div>
              <span style={label}>{consultantName}&apos;s fee</span>
              <div style={{ display: 'flex', background: '#F1F5F9', borderRadius: 11, padding: 3, gap: 3 }}>
                <button type="button" style={seg(!asking)} aria-pressed={!asking} onClick={() => setNegotiate(false)}>Accept Fee</button>
                <button type="button" style={{ ...seg(asking), opacity: canNegotiate ? 1 : 0.5 }} aria-pressed={asking} disabled={!canNegotiate} onClick={() => setNegotiate(true)}>Negotiate</button>
              </div>
            </div>
          ) : <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>{consultantName}&apos;s fees are fixed, no negotiation.</p>}
          {asking && visitCharge != null && (
            <label style={{ ...label, margin: 0 }}>Visit charge you&apos;d like (₹, 0 = ask to waive)
              <input inputMode="numeric" value={visitAsk} onChange={e => setVisitAsk(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} style={{ ...input, marginTop: 4 }} />
            </label>
          )}
          {asking && (
            <label style={{ ...label, margin: 0 }}>Note about the fee (optional)
              <input value={offerNote} onChange={e => setOfferNote(e.target.value)} maxLength={200} placeholder="I can send 4–5 cases every month" style={{ ...input, marginTop: 4 }} />
            </label>
          )}
          <div style={{ background: '#F8FAFC', borderRadius: 12, padding: '10px 12px', fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {lines.filter(l => l.amount != null).map(l => (
              <div key={l.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{l.qty} × {l.name}{l.type === 'percent' ? <span style={{ color: '#64748B' }}> ({feeLabel(l)} of {inr(l.patient_fee || 0)})</span> : null}</span>
                <b style={{ whiteSpace: 'nowrap' }}>{asking ? <><s style={{ color: '#94A3B8', fontWeight: 500 }}>{feeLabel(l)}</s> {feeLabel(l, l.ask ?? l.amount)}</> : inr(lineCost(l, l.amount))}</b>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Visit Charge</span><b>{visitCharge == null ? 'None' : asking ? <><s style={{ color: '#94A3B8', fontWeight: 500 }}>{inr(visitCharge)}</s> {visitAskN ? inr(visitAskN) : 'Waive'}</> : inr(visitCharge)}</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E2E8F0', paddingTop: 6, marginTop: 2, fontWeight: 700 }}><span>{asking ? 'Their Fee' : 'Estimate'}</span><span>{inr(listed)}{plusAsk}</span></div>
            {asking && <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#095C99', fontSize: 15 }}><span>You&apos;d like</span><span>{inr(asked)}{plusAsk}</span></div>}
            <span style={{ fontSize: 12.5, color: '#64748B' }}>
              {asking
                ? `${listed > asked ? `${inr(listed - asked)} below their fee. ` : ''}${consultantName} accepts it or offers you a new price. The visit is confirmed only once you both agree.`
                : `From ${consultantName}'s listed fees. Patients never see this.`}
            </span>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="req-what" style={label}>{fees.length ? 'Teeth and details' : 'What for'}{lines.length ? ' (optional)' : ''}</label>
        <input id="req-what" value={procedures} onChange={e => setProcedures(e.target.value)} maxLength={200} placeholder="2 RCTs (36, 46), 1 retreatment" style={input} />
      </div>
      <div>
        <label htmlFor="req-note" style={label}>Note to the Consultant (Optional)</label>
        <textarea id="req-note" value={note} onChange={e => setNote(e.target.value)} maxLength={300} rows={2} placeholder="Calcified canals on 46. Rotary available." style={{ ...input, resize: 'vertical' }} />
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {xrays.map(u => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt="X-ray" style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover', background: '#0F1923' }} />
        ))}
        {xrays.length < 4 && (
          <label style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 14px', border: '1px dashed #94A3B8', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', color: '#334155' }}>
            {uploading ? 'Uploading…' : 'Add X-Ray or Photo'}
            <input type="file" accept="image/*" multiple onChange={upload} style={{ display: 'none' }} />
          </label>
        )}
      </div>
      <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Never add the patient&apos;s name. Crop names off X-rays. Only {consultantName} sees them.</p>
      <button type="submit" disabled={busy || uploading} style={{ minHeight: 48, borderRadius: 11, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15.5, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Sending…' : asking ? 'Send Request, Negotiate Fee' : lines.length ? 'Send Request, Accept Fee' : 'Send Request on WhatsApp'}
      </button>
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B' }}>{err}</p>}
      <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Fees are agreed between you two and stay private. DentistIn takes nothing.</p>
    </form>
  )
}
