'use client'

// Owner's "Open to Work" switch on their profile and home (3 Dec 2026).
// Posts to /api/me/open-to-work. 4 Dec 2026: who can see it (clinic owners
// only, or nobody), hide from my current clinic, and job alerts.
import { useState } from 'react'
import Link from 'next/link'
import { OPEN_TO_WORK_ROLES } from '@/lib/student'

export default function OpenToWorkCard({ initialOpen, initialRoles, initialPlace, initialVisibility = 'clinics', initialHideCurrent = true, initialAlerts = true }: {
  initialOpen: boolean; initialRoles: string[]; initialPlace: string
  initialVisibility?: 'clinics' | 'hidden'; initialHideCurrent?: boolean; initialAlerts?: boolean
}) {
  const [visibility, setVisibility] = useState<'clinics' | 'hidden'>(initialVisibility)
  const [hideCurrent, setHideCurrent] = useState(initialHideCurrent)
  const [alerts, setAlerts] = useState(initialAlerts)
  const [open, setOpen] = useState(initialOpen)
  const [roles, setRoles] = useState<string[]>(initialRoles)
  const [place, setPlace] = useState(initialPlace)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function save(nextOpen: boolean) {
    setBusy(true); setMsg('')
    try {
      const res = await fetch('/api/me/open-to-work', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ open: nextOpen, roles, place, visibility, hideCurrent, alerts }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) { setMsg(data.error || 'Could not save right now.'); return }
      setOpen(nextOpen); setEditing(false)
      setMsg(nextOpen
        ? (visibility === 'hidden' ? 'Saved. Nobody sees it, and you still get job alerts.' : 'Saved. Only clinic owners on DentistIn can see it. Patients and Google never do.')
        : 'Open to Work is off.')
    } catch {
      setMsg('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const chip = (on: boolean): React.CSSProperties => ({
    minHeight: 40, padding: '0 14px', borderRadius: 999, fontSize: 14, fontWeight: 700, cursor: 'pointer',
    border: `1.5px solid ${on ? '#15803D' : '#CBD5E1'}`, background: on ? '#DCFCE7' : '#fff', color: on ? '#166534' : '#334155',
    fontFamily: 'var(--font-body)',
  })
  const btn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 16px', borderRadius: 10,
    border: 'none', background: '#15803D', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)',
  }
  const ghost: React.CSSProperties = { ...btn, background: '#fff', color: '#0F1923', border: '1px solid #CBD5E1' }
  const opt: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, color: '#0F1923', lineHeight: 1.45, cursor: 'pointer' }
  const box: React.CSSProperties = { width: 20, height: 20, marginTop: 1, flex: 'none', accentColor: '#15803D' }

  return (
    <section style={{ background: open ? '#F0FDF4' : '#fff', border: `1px solid ${open ? '#BBF7D0' : '#E2E8F0'}`, borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16, color: '#0F1923' }}>Open to Work</div>
          <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
            {open
              ? [roles.join(', ') || 'Any role', place, visibility === 'hidden' ? 'Hidden' : 'Clinic owners only'].filter(Boolean).join(' · ')
              : 'Show clinics you\'re looking for an associate, consultant or locum job.'}
          </div>
        </div>
        {!editing && (open
          ? <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setEditing(true)} style={ghost}>Edit</button>
              <button type="button" disabled={busy} onClick={() => save(false)} style={ghost}>Turn Off</button>
            </div>
          : <button type="button" onClick={() => setEditing(true)} style={btn}>Turn On</button>)}
      </div>
      {editing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#475569' }}>Looking For</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {OPEN_TO_WORK_ROLES.map(r => {
              const on = roles.includes(r)
              return <button key={r} type="button" aria-pressed={on} onClick={() => setRoles(p => on ? p.filter(x => x !== r) : [...p, r])} style={chip(on)}>{r}</button>
            })}
          </div>
          <label htmlFor="otw-place" style={{ fontSize: 13, fontWeight: 700, color: '#475569' }}>Where</label>
          <input id="otw-place" value={place} maxLength={80} onChange={e => setPlace(e.target.value)} placeholder="e.g. Pune, Mumbai or anywhere in Maharashtra"
            style={{ minHeight: 44, padding: '8px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)' }} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#475569' }}>Who Can See It</div>
          <label style={opt}>
            <input type="radio" name="otw-vis" checked={visibility === 'clinics'} onChange={() => setVisibility('clinics')} style={box} />
            <span><b>Clinic owners on DentistIn</b><br /><span style={{ fontSize: 13, color: '#475569' }}>Recommended. Not patients, not Google.</span></span>
          </label>
          <label style={opt}>
            <input type="radio" name="otw-vis" checked={visibility === 'hidden'} onChange={() => setVisibility('hidden')} style={box} />
            <span><b>Nobody, I&apos;ll just apply to jobs</b><br /><span style={{ fontSize: 13, color: '#475569' }}>You still get job alerts.</span></span>
          </label>
          <label style={opt}>
            <input type="checkbox" checked={hideCurrent} onChange={e => setHideCurrent(e.target.checked)} style={box} />
            <span><b>Hide from my current clinic</b><br /><span style={{ fontSize: 13, color: '#475569' }}>The clinic that added you to its team won&apos;t see it.</span></span>
          </label>
          <label style={opt}>
            <input type="checkbox" checked={alerts} onChange={e => setAlerts(e.target.checked)} style={box} />
            <span><b>Job alerts</b><br /><span style={{ fontSize: 13, color: '#475569' }}>At most one a day, for jobs in your city and roles.</span></span>
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy} onClick={() => save(true)} style={btn}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setEditing(false)} style={ghost}>Cancel</button>
          </div>
        </div>
      )}
      {msg && <div style={{ fontSize: 13, color: '#166534', fontWeight: 600 }}>{msg}</div>}
      {open && !editing && <Link href="/jobs" style={{ fontSize: 14, fontWeight: 700, color: '#15803D' }}>See Jobs Near You →</Link>}
    </section>
  )
}
