'use client'
// Ask for likes (DentistIn Contests, 5 Dec 2026):
//   - "Share On WhatsApp": opens the dentist's own WhatsApp with the message
//     ready. Not limited: it's their own number (Ashish, 5 Dec 2026).
//   - "Ask Colleagues In DentistIn · N Left": pick colleagues (verified
//     dentists you follow or who follow you); each gets a DentistIn alert.
//     Limited to 5 per entry per month.
import { useState } from 'react'
import { ui } from './styles'

interface Candidate { id: string; name: string; cityName: string | null }

export default function AskButton({ entryId, left }: { entryId: string; left: number }) {
  const [asksLeft, setLeft] = useState(left)
  const [open, setOpen] = useState(false)
  const [people, setPeople] = useState<Candidate[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const share = async () => {
    setError(null)
    // Open the window first so the browser doesn't block it as a pop-up.
    const win = window.open('', '_blank')
    try {
      const r = await fetch(`/api/contests/entries/${entryId}/share`, { method: 'POST' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not open WhatsApp.')
      if (win) win.location.href = d.url
      else window.location.href = d.url
    } catch (e) { win?.close(); setError((e as Error).message) }
  }

  const openPicker = async () => {
    setOpen(o => !o); setError(null); setNote(null)
    if (people) return
    try {
      const r = await fetch(`/api/contests/entries/${entryId}/ask`)
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not load colleagues.')
      setPeople(d.candidates); setLeft(d.asksLeft)
    } catch (e) { setError((e as Error).message) }
  }

  const toggle = (id: string) => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : p.length >= asksLeft ? p : [...p, id])

  const send = async () => {
    setBusy(true); setError(null)
    try {
      const r = await fetch(`/api/contests/entries/${entryId}/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentistIds: picked }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not send.')
      setLeft(d.asksLeft)
      setPeople(ps => (ps || []).filter(p => !picked.includes(p.id)))
      setNote(`Asked ${d.sent} ${d.sent === 1 ? 'colleague' : 'colleagues'} in DentistIn.`)
      setPicked([]); setOpen(false)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button type="button" onClick={share} style={{ ...ui.btn, background: '#16A34A', width: '100%' }}>Share On WhatsApp</button>
      <button type="button" onClick={openPicker} disabled={asksLeft <= 0} aria-expanded={open}
        style={{ ...ui.btnGhost, width: '100%', color: asksLeft > 0 ? '#1D4ED8' : '#64748B' }}>
        {asksLeft > 0 ? `Ask Colleagues In DentistIn · ${asksLeft} Left` : 'All 5 In-App Asks Used'}
      </button>
      {open && (
        <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {people === null ? <span style={{ fontSize: 14, color: '#475569' }}>Loading…</span>
            : people.length === 0 ? <span style={{ fontSize: 14, color: '#475569' }}>No verified colleagues to ask yet. Follow colleagues, or share on WhatsApp.</span>
            : (
              <>
                <span style={{ fontSize: 13, color: '#475569' }}>Pick up to {asksLeft}. They get a DentistIn alert.</span>
                <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {people.map(p => (
                    <label key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 40, fontSize: 14 }}>
                      <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} disabled={!picked.includes(p.id) && picked.length >= asksLeft} />
                      <span>{p.name}{p.cityName ? ` · ${p.cityName}` : ''}</span>
                    </label>
                  ))}
                </div>
                <button type="button" onClick={send} disabled={busy || picked.length === 0} style={ui.btn}>{busy ? 'Sending…' : picked.length ? `Send To ${picked.length} ${picked.length === 1 ? 'Colleague' : 'Colleagues'}` : 'Pick Colleagues'}</button>
              </>
            )}
        </div>
      )}
      {note && <span style={{ fontSize: 13, color: '#15803D' }}>{note}</span>}
      {error && <span role="alert" style={{ fontSize: 13, color: '#B91C1C' }}>{error}</span>}
    </div>
  )
}
