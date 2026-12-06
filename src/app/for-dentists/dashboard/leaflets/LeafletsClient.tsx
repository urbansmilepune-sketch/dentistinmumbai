'use client'

// Patient Leaflets: pick a sheet and a language, preview, edit, and send as a
// JPG, PDF or WhatsApp text (6 Dec 2026). The picture is drawn in the
// browser (src/lib/brandedSheet.ts) so Indian scripts render correctly.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LEAFLETS, LEAFLET_LANGS, leafletText, leafletMessage, contactLabel, savedKey, LEAFLET_LINES_MAX, type LeafletLangCode, type LeafletText } from '@/lib/leaflets'
import { drawSheet, canvasJpeg, canvasPdf, downloadBlob, shareFile, type SheetClinic } from '@/lib/brandedSheet'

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

export default function LeafletsClient({ saved, canSave, clinic }: { saved: Saved; canSave: boolean; clinic: SheetClinic }) {
  const router = useRouter()
  const [key, setKey] = useState(LEAFLETS[0].key)
  const [lang, setLang] = useState<LeafletLangCode>('en')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ title: '', intro: '', points: '', call: '' })
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null)

  const langInfo = LEAFLET_LANGS.find(l => l.code === lang)!
  const text = leafletText(key, lang, saved[savedKey(key, lang)]) as LeafletText
  const fileBase = `${key}-${lang}-aftercare`
  const sig = JSON.stringify([key, lang, text, clinic.name, clinic.phone])

  async function render() {
    return drawSheet({ title: text.title, intro: text.intro, points: text.points, callout: text.call, contactLabel: contactLabel(lang) }, clinic, langInfo.script)
  }

  // Redraw the preview when the sheet, language or saved text changes.
  useEffect(() => {
    let live = true
    render().then(c => { if (live) setPreview({ id: sig, url: c.toDataURL('image/jpeg', 0.85) }) }).catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  function pick(k: string) { setKey(k); setEditing(false); setMsg(''); setErr('') }
  function pickLang(l: LeafletLangCode) { setLang(l); setEditing(false); setMsg(''); setErr('') }
  function startEdit() {
    setDraft({ title: text.title, intro: text.intro, points: text.points.join('\n'), call: text.call })
    setEditing(true); setMsg(''); setErr('')
  }

  async function save() {
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/dentist/leaflets', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, lang, title: draft.title, intro: draft.intro, call: draft.call, points: draft.points.split('\n').map(s => s.trim()).filter(Boolean) }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); return }
      setEditing(false); setMsg('Saved. Your version is what patients get.'); router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function reset() {
    setBusy(true); setErr('')
    try {
      const res = await fetch(`/api/dentist/leaflets?key=${key}&lang=${lang}`, { method: 'DELETE' })
      if (!res.ok) { setErr('Could not reset. Please try again.'); return }
      setEditing(false); setMsg('Back to the standard sheet.'); router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function exportAs(kind: 'share' | 'jpg' | 'pdf') {
    setErr(''); setMsg(''); setBusy(true)
    try {
      const canvas = await render()
      if (kind === 'pdf') { downloadBlob(await canvasPdf(canvas), `${fileBase}.pdf`); setMsg('PDF downloaded. Print it or attach it in WhatsApp.'); return }
      const jpg = await canvasJpeg(canvas)
      if (kind === 'share' && await shareFile(jpg, `${fileBase}.jpg`, text.title)) return
      downloadBlob(jpg, `${fileBase}.jpg`)
      setMsg('Picture downloaded. Attach it in WhatsApp.')
    } catch { setErr('Could not make the file. Please try again.') } finally { setBusy(false) }
  }

  const waHref = `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(leafletMessage(text, clinic, lang))}`
  const translated = lang !== 'en' && !text.edited

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Language</span>
        <div role="radiogroup" aria-label="Language" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {LEAFLET_LANGS.map(l => {
            const on = l.code === lang
            return (
              <button key={l.code} type="button" role="radio" aria-checked={on} onClick={() => pickLang(l.code)}
                style={{ ...btn, minHeight: 36, padding: '0 12px', borderRadius: 999, fontWeight: 600, ...(on ? { background: '#EFF6FF', border: '2px solid #0B6FB8', color: '#0B6FB8' } : {}) }}>
                {l.code === 'en' ? 'English' : `${l.native} · ${l.label}`}
              </button>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 300px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
          {LEAFLETS.map(l => {
            const on = l.key === key
            const mine = saved[savedKey(l.key, lang)]
            const t = leafletText(l.key, lang, mine)
            return (
              <button key={l.key} type="button" onClick={() => pick(l.key)} aria-pressed={on}
                style={{ textAlign: 'left', padding: '12px 12px', borderRadius: 12, border: on ? '2px solid #0B6FB8' : '1px solid #E2E8F0', background: on ? '#EFF6FF' : '#fff', cursor: 'pointer', fontFamily: 'var(--font-body)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span aria-hidden="true" style={{ fontSize: 20 }}>{l.emoji}</span>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0F1923', lineHeight: 1.3 }}>{t?.title || l.title}</span>
                {mine && <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0B6FB8' }}>Your Version</span>}
              </button>
            )
          })}
        </div>

        <div style={{ flex: '1 1 380px', maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!editing ? (
            <>
              {preview && preview.id === sig
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={preview.url} alt={text.title} style={{ width: '100%', borderRadius: 12, border: '1px solid #E2E8F0' }} />
                : <div style={{ width: '100%', aspectRatio: '3 / 4', borderRadius: 12, border: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: '#64748B' }}>Preparing preview…</div>}
              {translated && (
                <p style={{ margin: 0, fontSize: 12.5, color: '#92400E', background: '#FFFBEB', borderRadius: 8, padding: '8px 10px', lineHeight: 1.5 }}>
                  Translated from English by AI. Please have someone who reads {langInfo.label} check it once, then tap Edit to fix any word and save your version.
                </p>
              )}
              {!clinic.logo && <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Tip: add your clinic logo in Edit Profile and it appears on every leaflet.</p>}
              <label style={label}>
                Patient&apos;s WhatsApp Number (optional)
                <input value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" placeholder="Leave empty to pick in WhatsApp" style={field} />
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" disabled={busy} onClick={() => exportAs('share')} style={primary}>Share Picture</button>
                <a href={waHref} target="_blank" rel="noopener noreferrer" style={green}>Send as Text on WhatsApp</a>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" disabled={busy} onClick={() => exportAs('jpg')} style={btn}>Download JPG</button>
                <button type="button" disabled={busy} onClick={() => exportAs('pdf')} style={btn}>Download PDF</button>
                <button type="button" onClick={startEdit} style={btn}>Edit</button>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 16 }}>
              <p style={{ margin: 0, fontSize: 13, color: '#92400E', background: '#FFFBEB', borderRadius: 8, padding: '8px 10px', lineHeight: 1.5 }}>
                Editing the {langInfo.label} sheet. Check every line matches how you practise. What you save here is what your patients receive.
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
                {text.edited && <button type="button" disabled={busy} onClick={reset} style={{ ...btn, border: 'none', color: '#64748B' }}>Reset to Standard</button>}
              </div>
              {!canSave && <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Saving your own version opens after a quick update. You can still send the standard leaflet.</p>}
            </div>
          )}
          {msg && <div style={{ fontSize: 13.5, color: '#166534', fontWeight: 700 }}>{msg}</div>}
          {err && <div role="alert" style={{ fontSize: 13.5, color: '#991B1B' }}>{err}</div>}
        </div>
      </div>
    </div>
  )
}
