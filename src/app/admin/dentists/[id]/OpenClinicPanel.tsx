'use client'

// "Open Their Clinic Panel" (9 Dec 2026): owner admin opens a dentist's real
// clinic panel in a new window, View Only by default. See src/lib/adminView.ts.

import { useState } from 'react'
import { C } from '../../ceoUi'

const REASONS = ['Dentist Asked For Help', 'Fix A Bug', 'Check Their Data', 'Set Up Their Clinic', 'Other']

export default function OpenClinicPanel({ dentistId, name, style }: { dentistId: string; name: string; style: React.CSSProperties }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(REASONS[0])
  const [other, setOther] = useState('')
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function go() {
    const why = reason === 'Other' ? other.trim() : reason
    if (why.length < 3) { setErr('Please type a reason.'); return }
    setBusy(true); setErr(null)
    // Open the window now (a click), then point it at the link, so pop-up
    // blockers don't stop it.
    const win = window.open('about:blank', '_blank')
    try {
      const r = await fetch('/api/admin/clinic-view/start', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dentistId, reason: why, mode }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.url) throw new Error(j.error || 'Could not open the clinic panel.')
      if (win) win.location.href = j.url
      else window.location.href = j.url
      setOpen(false)
    } catch (e) {
      win?.close()
      setErr(e instanceof Error ? e.message : 'Could not open the clinic panel.')
    } finally {
      setBusy(false)
    }
  }

  const choice = (on: boolean): React.CSSProperties => ({
    flex: 1, textAlign: 'left', cursor: 'pointer', borderRadius: 12, padding: 12, fontFamily: 'inherit', color: C.text,
    border: on ? `2px solid ${C.blue}` : `1px solid ${C.border}`, background: on ? C.blueSoft : '#fff',
  })

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={{ ...style, background: '#EF8232', color: '#fff', border: 'none', cursor: 'pointer' }}>
        Open Their Clinic Panel
      </button>
      {open && (
        <div role="dialog" aria-modal="true" onClick={() => !busy && setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, padding: 24, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 20px 50px rgba(15,23,42,.3)' }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>Open {name}&apos;s Clinic Panel</div>
            <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.5 }}>
              You will see exactly what they see: patients, appointments, visits, bills, income, expenses, staff and settings. It opens in a new window, and your admin stays signed in here.
            </div>
            <label style={{ fontSize: 13, fontWeight: 700 }}>Why Are You Opening It?
              <select value={reason} onChange={e => setReason(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 6, height: 44, borderRadius: 10, border: '1px solid #CBD5E1', padding: '0 10px', fontSize: 14, fontFamily: 'inherit' }}>
                {REASONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </label>
            {reason === 'Other' && (
              <input value={other} onChange={e => setOther(e.target.value)} maxLength={200} placeholder="Type the reason" style={{ height: 44, borderRadius: 10, border: '1px solid #CBD5E1', padding: '0 12px', fontSize: 14, fontFamily: 'inherit' }} />
            )}
            <div style={{ fontSize: 13, fontWeight: 700 }}>Mode</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setMode('view')} style={choice(mode === 'view')}>
                <div style={{ fontWeight: 700 }}>View Only</div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Look at everything. Nothing can be saved.</div>
              </button>
              <button type="button" onClick={() => setMode('edit')} style={choice(mode === 'edit')}>
                <div style={{ fontWeight: 700 }}>Edit</div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Change their data. Every change is recorded.</div>
              </button>
            </div>
            <div style={{ background: C.orangeSoft, border: '1px solid #F6C9A6', borderRadius: 12, padding: 12, fontSize: 13, lineHeight: 1.5 }}>
              <b>Always on:</b> no WhatsApp, SMS, email or app alert goes to their patients or to them while you are inside. It closes by itself after 30 minutes.
            </div>
            <div style={{ fontSize: 12, color: C.muted }}>Recorded in the Clinic Access Log with your name, the reason and the time.</div>
            {err && <div style={{ color: C.orangeText, fontSize: 13, fontWeight: 600 }}>{err}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setOpen(false)} disabled={busy} style={{ ...style, background: '#fff', color: C.text, border: `1px solid ${C.border}`, cursor: 'pointer' }}>Cancel</button>
              <button type="button" onClick={go} disabled={busy} style={{ ...style, background: '#EF8232', color: '#fff', border: 'none', cursor: 'pointer', opacity: busy ? 0.7 : 1 }}>
                {busy ? 'Opening…' : 'Open In New Window'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
