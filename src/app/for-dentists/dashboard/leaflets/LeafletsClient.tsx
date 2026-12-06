'use client'

// Patient Leaflets picker, preview, edit and send (6 Dec 2026).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LEAFLETS, leafletText, leafletMessage, LEAFLET_LINES_MAX, type LeafletText } from '@/lib/leaflets'

type Saved = Record<string, { title: string | null; intro: string | null; points: string[]; call: string | null }>

const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42, padding: '0 16px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)', textDecoration: 'none' }
const primary: React.CSSProperties = { ...btn, background: '#0B6FB8', color: '#fff', border: '1px solid #0B6FB8' }
const green: React.CSSProperties = { ...btn, background: '#16A34A', color: '#fff', border: '1px solid #16A34A' }
const field: React.CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid #CBD5E1', borderRadius: 10, padding: '10px 12px', fontSize: 14, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }
const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 700, color: '#334155' }

function waNumber(raw: string): string {
  const d = raw.replace(/\D/g, '')
  return d.length === 10 ? `91${d}` : d
}

export default function LeafletsClient({ saved, canSave, clinic }: { saved: Saved; canSave: boolean; clinic: { name: string; phone: string | null; hasLogo: boolean } }) {
  const router = useRouter()
  const [key, setKey] = useState(LEAFLETS[0].key)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ title: '', intro: '', points: '', call: '' })
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const text = leafletText(key, saved[key]) as LeafletText
  const imgUrl = `/api/dentist/leaflets/image?key=${key}&v=${version}`

  function pick(k: string) { setKey(k); setEditing(false); setMsg(''); setErr('') }
  function startEdit() {
    setDraft({ title: text.title, intro: text.intro, points: text.points.join('\n'), call: text.call })
    setEditing(true); setMsg(''); setErr('')
  }

  async function save() {
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/dentist/leaflets', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, title: draft.title, intro: draft.intro, call: draft.call, points: draft.points.split('\n').map(s => s.trim()).filter(Boolean) }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); return }
      setEditing(false); setVersion(v => v + 1); setMsg('Saved. Your version is what patients get.'); router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function reset() {
    setBusy(true); setErr('')
    try {
      const res = await fetch(`/api/dentist/leaflets?key=${key}`, { method: 'DELETE' })
      if (!res.ok) { setErr('Could not reset. Please try again.'); return }
      setEditing(false); setVersion(v => v + 1); setMsg('Back to the standard sheet.'); router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function sharePicture() {
    setErr(''); setMsg('')
    try {
      const res = await fetch(imgUrl)
      if (!res.ok) { setErr('Could not make the picture. Please try again.'); return }
      const blob = await res.blob()
      const file = new File([blob], `${key}-aftercare.png`, { type: 'image/png' })
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: text.title }).catch(() => {})
        return
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      setMsg('Picture downloaded. Attach it in WhatsApp.')
    } catch { setErr('Could not share. Please try again.') }
  }

  const waText = encodeURIComponent(leafletMessage(text, clinic))
  const waHref = `https://wa.me/${waNumber(phone)}?text=${waText}`

  return (
    <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <div style={{ flex: '1 1 300px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
        {LEAFLETS.map(l => {
          const on = l.key === key
          return (
            <button key={l.key} type="button" onClick={() => pick(l.key)} aria-pressed={on}
              style={{ textAlign: 'left', padding: '12px 12px', borderRadius: 12, border: on ? '2px solid #0B6FB8' : '1px solid #E2E8F0', background: on ? '#EFF6FF' : '#fff', cursor: 'pointer', fontFamily: 'var(--font-body)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span aria-hidden="true" style={{ fontSize: 20 }}>{l.emoji}</span>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0F1923', lineHeight: 1.3 }}>{saved[l.key]?.title || l.title}</span>
              {saved[l.key] && <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0B6FB8' }}>Your Version</span>}
            </button>
          )
        })}
      </div>

      <div style={{ flex: '1 1 380px', maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!editing ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={imgUrl} src={imgUrl} alt={text.title} style={{ width: '100%', borderRadius: 12, border: '1px solid #E2E8F0', background: '#F8FAFC', minHeight: 300 }} />
            {!clinic.hasLogo && <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Tip: add your clinic logo in Edit Profile and it appears on every leaflet.</p>}
            <label style={label}>
              Patient&apos;s WhatsApp Number (optional)
              <input value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" placeholder="Leave empty to pick in WhatsApp" style={field} />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={sharePicture} style={primary}>Share Picture</button>
              <a href={waHref} target="_blank" rel="noopener noreferrer" style={green}>Send as Text on WhatsApp</a>
              <a href={imgUrl} target="_blank" rel="noopener noreferrer" style={btn}>Open to Print</a>
              <button type="button" onClick={startEdit} style={btn}>Edit</button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 16 }}>
            <p style={{ margin: 0, fontSize: 13, color: '#92400E', background: '#FFFBEB', borderRadius: 8, padding: '8px 10px', lineHeight: 1.5 }}>
              Check every line matches how you practise. What you save here is what your patients receive.
            </p>
            <label style={label}>Title<input value={draft.title} maxLength={60} onChange={e => setDraft({ ...draft, title: e.target.value })} style={field} /></label>
            <label style={label}>Opening Line<input value={draft.intro} maxLength={200} onChange={e => setDraft({ ...draft, intro: e.target.value })} style={field} /></label>
            <label style={label}>
              Instructions (one per line, up to {LEAFLET_LINES_MAX})
              <textarea value={draft.points} onChange={e => setDraft({ ...draft, points: e.target.value })} style={{ ...field, minHeight: 220, lineHeight: 1.5 }} />
            </label>
            <label style={label}>When to Call Us<textarea value={draft.call} maxLength={200} onChange={e => setDraft({ ...draft, call: e.target.value })} style={{ ...field, minHeight: 60 }} /></label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" disabled={busy || !canSave} onClick={save} style={{ ...primary, opacity: busy || !canSave ? 0.55 : 1 }}>Save My Version</button>
              <button type="button" onClick={() => setEditing(false)} style={btn}>Cancel</button>
              {saved[key] && <button type="button" disabled={busy} onClick={reset} style={{ ...btn, border: 'none', color: '#64748B' }}>Reset to Standard</button>}
            </div>
            {!canSave && <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Saving your own version opens after a quick update. You can still send the standard leaflet.</p>}
          </div>
        )}
        {msg && <div style={{ fontSize: 13.5, color: '#166534', fontWeight: 700 }}>{msg}</div>}
        {err && <div role="alert" style={{ fontSize: 13.5, color: '#991B1B' }}>{err}</div>}
      </div>
    </div>
  )
}
