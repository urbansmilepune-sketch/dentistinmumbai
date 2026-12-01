'use client'

// Admin "Send back for new photos" (1 Dec 2026, case-photo-privacy mockup
// screen 1). Pick a reason, edit the message, confirm. The case leaves the
// site at once; photos and replies are kept.

import { useState } from 'react'

const REASONS = [
  { label: "Patient's face or eyes are visible", text: 'The patient’s face is visible. Please upload new photos with the eyes covered or the face cropped out. A close-up of the teeth only is perfect.' },
  { label: 'Name, phone or ID visible in a photo or X-ray', text: 'A name, phone number or ID is visible in a photo or X-ray. Please upload new photos with it covered or cropped out.' },
  { label: 'Photo is blurry or does not match the case', text: 'One of the photos is blurry or does not match the case. Please upload clearer photos.' },
  { label: 'Other', text: '' },
]

export default function SendBackModal({ title, busy, onCancel, onConfirm }: {
  title: string
  busy: boolean
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const [pick, setPick] = useState(0)
  const [text, setText] = useState(REASONS[0].text)
  const [err, setErr] = useState('')

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onCancel}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 460, maxHeight: '94vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ fontWeight: 800, fontSize: 17, color: '#0F172A' }}>Send back for new photos</div>
        <div style={{ fontSize: 12, color: '#64748B', marginBottom: 12 }}>{title}</div>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>Why are you sending it back?</div>
        {REASONS.map((r, i) => (
          <label key={r.label} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, padding: '5px 0', cursor: 'pointer' }}>
            <input type="radio" name="sendback-reason" checked={pick === i} onChange={() => { setPick(i); setText(r.text); setErr('') }} style={{ marginTop: 3 }} />
            {r.label}
          </label>
        ))}
        <textarea value={text} onChange={e => { setText(e.target.value); setErr('') }} rows={4} maxLength={500}
          placeholder="Message to the dentist"
          style={{ width: '100%', marginTop: 8, fontSize: 16, fontFamily: 'var(--font-body)', border: '1px solid #E2E8F0', borderRadius: 9, padding: 10, resize: 'vertical' }} />
        <div style={{ fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 1.5 }}>
          The case leaves the public site and Google at once. Photos and replies are kept. The dentist sees this message on the case and on their home page, and gets a phone alert if they turned alerts on. WhatsApp is sent only after the new template is approved.
        </div>
        {err && <div style={{ color: '#B91C1C', fontSize: 13, fontWeight: 600, marginTop: 8 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
          <button onClick={onCancel} style={{ padding: '9px 14px', minHeight: 38, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Cancel</button>
          <button disabled={busy} onClick={() => { if (!text.trim()) { setErr('Write a short message for the dentist.'); return } onConfirm(text.trim()) }}
            style={{ padding: '9px 14px', minHeight: 38, background: '#DC2626', color: '#fff', border: 'none', borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)' }}>
            {busy ? 'Sending back…' : 'Unpublish and tell dentist'}
          </button>
        </div>
      </div>
    </div>
  )
}
