'use client'

// Help in a crisis forms (6 Dec 2026): ask for help, offer help.
import { useState } from 'react'
import { btn, primary, field, usePost, ErrLine } from './LoveButtons'
import { HELP_KINDS } from '@/lib/helpKinds'

export function HelpComposer({ city }: { city: string }) {
  const [kind, setKind] = useState<string>('equipment')
  const [body, setBody] = useState('')
  const [area, setArea] = useState('')
  const [neededBy, setNeededBy] = useState('')
  const { post, busy, err } = usePost()
  const example = HELP_KINDS.find(k => k.key === kind)?.example || ''
  const ok = body.trim().length >= 10
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontWeight: 700, fontSize: 14 }}>What Do You Need?</span>
      <div role="radiogroup" aria-label="Kind of help" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {HELP_KINDS.map(k => (
          <button key={k.key} type="button" role="radio" aria-checked={kind === k.key} onClick={() => setKind(k.key)}
            style={{ ...btn, minHeight: 36, borderRadius: 999, ...(kind === k.key ? { background: '#EFF6FF', borderColor: '#1D4ED8', color: '#1D4ED8' } : {}) }}>{k.label}</button>
        ))}
      </div>
      <label htmlFor="help-body" style={{ position: 'absolute', left: -9999 }}>Details</label>
      <textarea id="help-body" value={body} onChange={e => setBody(e.target.value)} maxLength={600} placeholder={example} style={{ ...field, minHeight: 84 }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 180px', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#475569' }}>
          Area in {city} (optional)
          <input value={area} onChange={e => setArea(e.target.value)} maxLength={80} placeholder="e.g. Kothrud" style={field} />
        </label>
        <label style={{ flex: '1 1 140px', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#475569' }}>
          Needed By (optional)
          <input type="date" value={neededBy} onChange={e => setNeededBy(e.target.value)} style={field} />
        </label>
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Colleagues in {city} see your name, city and area. Your phone number is shared only with the colleague whose offer you accept.</p>
      <div><button type="button" disabled={busy || !ok} style={{ ...primary, opacity: busy || !ok ? 0.55 : 1 }}
        onClick={async () => { if (await post('/api/help', { kind, body, area, neededBy })) { setBody(''); setArea(''); setNeededBy('') } }}>Ask Colleagues Nearby</button></div>
      <ErrLine err={err} />
    </div>
  )
}

export function OfferHelp({ requestId }: { requestId: string }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const { post, busy, err } = usePost()
  if (!open) return <button type="button" style={primary} onClick={() => setOpen(true)}>I Can Help</button>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={300} aria-label="Your Offer"
        placeholder="e.g. I have a spare one in Baner. Pick it up after 6 pm." style={{ ...field, minHeight: 64 }} />
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy} style={{ ...primary, opacity: busy ? 0.6 : 1 }}
          onClick={() => post('/api/help/offer', { requestId, note })}>Send Offer</button>
        <button type="button" style={btn} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <ErrLine err={err} />
    </div>
  )
}
