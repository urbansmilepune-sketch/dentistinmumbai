'use client'

// "My Special Dates" form on /milestones (6 Dec 2026). Birthday is optional
// and only told to colleagues who follow you if you tick the box.

import { useState } from 'react'

export default function SpecialDatesForm({ initial }: {
  initial: { birthday: string | null; birthdayShow: boolean; clinicOpenedOn: string | null; practiceStartedOn: string | null }
  }) {
  const [clinicOpenedOn, setClinic] = useState(initial.clinicOpenedOn || '')
  const [practiceStartedOn, setPractice] = useState(initial.practiceStartedOn || '')
  const [birthday, setBirthday] = useState(initial.birthday || '')
  const [birthdayShow, setShow] = useState(initial.birthdayShow)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setMsg(null)
    try {
      const res = await fetch('/api/milestones/dates', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinicOpenedOn, practiceStartedOn, birthday, birthdayShow }),
      })
      const data = await res.json().catch(() => ({}))
      setMsg(res.ok ? { ok: true, text: 'Saved. We will remind you on the day.' } : { ok: false, text: data?.error || 'Could not save. Please try again.' })
    } catch { setMsg({ ok: false, text: 'Network error. Please try again.' }) } finally { setBusy(false) }
  }

  const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 }
  const lbl: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: '#0F1923' }
  const help: React.CSSProperties = { fontSize: 12.5, color: '#64748B', lineHeight: 1.45 }
  const input: React.CSSProperties = { minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 15, fontFamily: 'var(--font-body)', color: '#0F1923', background: '#fff' }
  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <label style={field}>
        <span style={lbl}>Clinic Opening Date</span>
        <input type="date" value={clinicOpenedOn} onChange={e => setClinic(e.target.value)} style={input} />
        <span style={help}>Each year on this day we prepare &ldquo;Your clinic turns 5&rdquo;. Safe for patients to see.</span>
      </label>
      <label style={field}>
        <span style={lbl}>Started Practice On</span>
        <input type="date" value={practiceStartedOn} onChange={e => setPractice(e.target.value)} style={input} />
        <span style={help}>Your first day as a dentist, after internship. The exact day is fine to guess. Shows as &ldquo;11 Years In Practice&rdquo; on your profile.</span>
      </label>
      <label style={field}>
        <span style={lbl}>Birthday (Optional)</span>
        <input type="date" value={birthday} onChange={e => setBirthday(e.target.value)} style={input} />
      </label>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, color: '#0F1923', lineHeight: 1.45, opacity: birthday ? 1 : 0.5 }}>
        <input type="checkbox" checked={birthdayShow && !!birthday} disabled={!birthday} onChange={e => setShow(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1 }} />
        <span>Let colleagues who follow me wish me on my birthday. <span style={help}>Your birthday and age are never shown on your profile or to patients.</span></span>
      </label>
      <button type="submit" disabled={busy} style={{ minHeight: 48, borderRadius: 12, border: 'none', background: '#1877F2', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', opacity: busy ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
        Save My Dates
      </button>
      {msg && <div role={msg.ok ? 'status' : 'alert'} style={{ fontSize: 14, color: msg.ok ? '#047857' : '#991B1B' }}>{msg.text}</div>}
    </form>
  )
}
