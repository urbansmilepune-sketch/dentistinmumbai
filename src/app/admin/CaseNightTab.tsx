'use client'

// Admin › Case Night (6 Dec 2026, features dentists will love, round 2).
// Schedule one case a week with one host (usually a senior). No video:
// dentists get a countdown on home and /case-night, tap Remind Me for a
// phone alert 10 minutes before, and discuss live in the case's replies.

import { useEffect, useState } from 'react'
import type { CaseNight } from '@/lib/caseNights'

const C = { text: '#0F172A', muted: '#475569', border: '#E2E8F0', soft: '#F8FAFC', blue: '#1877F2', green: '#15803D', red: '#B91C1C', amber: '#B45309' }
const input = { padding: '9px 11px', border: `1px solid ${C.border}`, borderRadius: 10, fontSize: 14, minWidth: 0 } as const
const btn = { padding: '9px 14px', borderRadius: 10, border: `1px solid ${C.border}`, background: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', color: C.text } as const

/** ISO → value for <input type="datetime-local"> in India time. */
function toLocalIST(iso: string): string {
  return new Date(Date.parse(iso) + 5.5 * 3600000).toISOString().slice(0, 16)
}
/** <input type="datetime-local"> value (India time) → ISO. */
function fromLocalIST(v: string): string {
  return new Date(Date.parse(v + ':00Z') - 5.5 * 3600000).toISOString()
}
function when(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
}

export default function CaseNightTab() {
  const [data, setData] = useState<{ enabled: boolean; nights: CaseNight[]; defaultSlot: string; now: number } | null>(null)
  const [caseRef, setCaseRef] = useState('')
  const [hostRef, setHostRef] = useState('')
  const [at, setAt] = useState('')
  const [minutes, setMinutes] = useState(30)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => fetch('/api/admin/case-nights').then(r => r.json()).then(d => { setData({ ...d, now: Date.now() }); if (d.defaultSlot) setAt(a => a || toLocalIST(d.defaultSlot)) }).catch(() => setMsg('Could not load'))
  useEffect(() => { load() }, [])

  const save = async () => {
    setBusy(true); setMsg('')
    const r = await fetch('/api/admin/case-nights', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseRef, hostRef, startsAt: fromLocalIST(at), minutes, note }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setMsg(d.error || 'Could not save'); return }
    setMsg('Scheduled. It shows on every dentist\'s home within 7 days of the night.'); setCaseRef(''); setHostRef(''); setNote(''); setAt(''); load()
  }
  const setStatus = async (id: string, status: string) => {
    await fetch('/api/admin/case-nights', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) }); load()
  }

  if (!data) return <div style={{ color: C.muted }}>{msg || 'Loading…'}</div>
  if (!data.enabled) return <div style={{ color: C.amber, fontSize: 14 }}>Case Night opens once the round 2 SQL (love-2/1-run-in-supabase.sql) is run in Supabase.</div>

  const now = data.now
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: C.text }}>Case Night</h2>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          One evening a week, one host, one case, about 30 minutes. No video: everyone discusses in the case&apos;s own replies, which update live. Dentists who tap Remind Me get a phone alert 10 minutes before. Pick a case with good photos and a clear question, and ask the host to be there at the start.
        </p>
      </div>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>Schedule a Night</div>
        <input style={input} value={caseRef} onChange={e => setCaseRef(e.target.value)} placeholder="Case link, e.g. dentistinindia.in/cases/...-a1bab95a" />
        <input style={input} value={hostRef} onChange={e => setHostRef(e.target.value)} placeholder="Host profile link or slug (blank = the case's author)" />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label style={{ fontSize: 12.5, color: C.muted, display: 'flex', flexDirection: 'column', gap: 4 }}>Starts (India time)
            <input type="datetime-local" style={input} value={at} onChange={e => setAt(e.target.value)} />
          </label>
          <label style={{ fontSize: 12.5, color: C.muted, display: 'flex', flexDirection: 'column', gap: 4 }}>Minutes
            <input type="number" min={10} max={120} style={{ ...input, width: 90 }} value={minutes} onChange={e => setMinutes(Number(e.target.value))} />
          </label>
        </div>
        <textarea style={{ ...input, minHeight: 60, fontFamily: 'inherit' }} value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="A line from the host (optional), e.g. Bring your own failed implant cases too" />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button style={{ ...btn, background: C.blue, color: '#fff', borderColor: C.blue }} disabled={busy || !caseRef.trim() || !at} onClick={save}>{busy ? 'Saving…' : 'Schedule'}</button>
          {msg && <span style={{ fontSize: 13, color: C.muted }}>{msg}</span>}
        </div>
      </div>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', fontWeight: 800, fontSize: 14 }}>Nights (Last 30 Days and Upcoming)</div>
        {data.nights.length === 0 && <div style={{ padding: '12px 14px', borderTop: `1px solid ${C.border}`, fontSize: 13, color: C.muted }}>None yet.</div>}
        {data.nights.map(n => {
          const past = Date.parse(n.startsAt) + n.minutes * 60000 < now
          return (
            <div key={n.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '12px 14px', borderTop: `1px solid ${C.border}`, flexWrap: 'wrap', opacity: n.status === 'cancelled' ? 0.55 : 1 }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <a href={`https://dentistinindia.in${n.caseHref}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, fontSize: 14, color: C.text, textDecoration: 'none' }}>{n.caseTitle}</a>
                <div style={{ fontSize: 12.5, color: C.muted }}>{when(n.startsAt)} · {n.minutes} min · host {n.host.name}</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: n.status === 'cancelled' ? C.red : past ? C.muted : C.green }}>
                  {n.status === 'cancelled' ? 'Cancelled' : `${n.rsvps} reminder${n.rsvps === 1 ? '' : 's'} set · ${n.replies} repl${n.replies === 1 ? 'y' : 'ies'}`}
                </div>
              </div>
              {!past && (n.status === 'cancelled'
                ? <button style={btn} onClick={() => setStatus(n.id, 'scheduled')}>Restore</button>
                : <button style={{ ...btn, color: C.red }} onClick={() => setStatus(n.id, 'cancelled')}>Cancel</button>)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
