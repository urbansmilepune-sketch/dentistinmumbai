'use client'

// Request form (screen 3 of the approved mockup): visit my clinic or send
// the patient to them, a day, what for, a note and up to 4 X-rays. Patient
// names are refused by the server. On success goes to /consultants/requests.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { fmtDate } from '@/lib/consultantSpecialties'

interface Slot { date: string; window: string; area: string }
interface Props { consultantId: string; consultantName: string; takesReferrals: boolean; canVisit: boolean; slots: Slot[]; clinicLabel: string }

const input: React.CSSProperties = { width: '100%', minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '10px 12px', fontSize: 16, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }
const label: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }

export default function RequestForm({ consultantId, consultantName, takesReferrals, canVisit, slots, clinicLabel }: Props) {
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
    setBusy(true); setErr(null)
    try {
      const res = await fetch('/api/consultants/requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultant_id: consultantId, mode, procedures, note, xray_urls: xrays,
          visit_date: slot?.date || null,
          time_window: slot ? slot.window : (otherDay.trim() || null),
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
          <button type="button" style={seg(mode === 'visit')} aria-pressed={mode === 'visit'} onClick={() => setMode('visit')}>Visit my clinic</button>
          <button type="button" style={seg(mode === 'send')} aria-pressed={mode === 'send'} onClick={() => setMode('send')}>Send patient to them</button>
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
            <span><b>Another day</b></span><span style={{ fontSize: 12.5, color: '#64748B' }}>they reply on WhatsApp</span>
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

      <div>
        <label htmlFor="req-what" style={label}>What for</label>
        <input id="req-what" value={procedures} onChange={e => setProcedures(e.target.value)} required minLength={3} maxLength={200} placeholder="2 RCTs (36, 46), 1 retreatment" style={input} />
      </div>
      <div>
        <label htmlFor="req-note" style={label}>Note to the consultant (optional)</label>
        <textarea id="req-note" value={note} onChange={e => setNote(e.target.value)} maxLength={300} rows={2} placeholder="Calcified canals on 46. Rotary available." style={{ ...input, resize: 'vertical' }} />
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {xrays.map(u => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt="X-ray" style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover', background: '#0F1923' }} />
        ))}
        {xrays.length < 4 && (
          <label style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 14px', border: '1px dashed #94A3B8', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', color: '#334155' }}>
            {uploading ? 'Uploading…' : 'Add X-ray or photo'}
            <input type="file" accept="image/*" multiple onChange={upload} style={{ display: 'none' }} />
          </label>
        )}
      </div>
      <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Never add the patient&apos;s name. Crop names off X-rays. Only {consultantName} sees them.</p>
      <button type="submit" disabled={busy || uploading} style={{ minHeight: 48, borderRadius: 11, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15.5, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Sending…' : 'Send request on WhatsApp'}
      </button>
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B' }}>{err}</p>}
      <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Fees are agreed between you two. DentistIn takes nothing.</p>
    </form>
  )
}
