'use client'

// Branded consent copy (6 Dec 2026): the consent text drawn with the clinic's
// logo, name and phone, as a picture (to share on WhatsApp) or a PDF (to print
// and sign). Drawn in the browser so Hindi, Marathi, Kannada, Telugu, Tamil,
// Bengali and Punjabi letters join correctly. See src/lib/brandedSheet.ts.
import { useState } from 'react'
import { drawSheet, detectScript, canvasJpeg, canvasPdf, downloadBlob, shareFile, type SheetClinic } from '@/lib/brandedSheet'

let brandingCache: Promise<SheetClinic | null> | null = null
function loadBranding(): Promise<SheetClinic | null> {
  if (!brandingCache) {
    brandingCache = fetch('/api/dentist/sheet-branding', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(b => { if (!b) brandingCache = null; return b })
  }
  return brandingCache
}

export interface ConsentSheetInput {
  title: string
  text: string
  patientName?: string | null
  date?: Date
  /** When set, shown instead of empty signature lines. */
  signedNote?: string | null
  fileBase: string
}

const DIVIDER = /^\s*[━─═_\-*=]{6,}\s*$/

function toContent(input: ConsentSheetInput) {
  const date = (input.date || new Date()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  const paragraphs = input.text
    .replace(/\r\n/g, '\n')
    .split('\n').filter(l => !DIVIDER.test(l)).join('\n')
    .split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  return {
    title: input.title || 'Consent Form',
    intro: [input.patientName ? `Patient: ${input.patientName}` : '', `Date: ${date}`].filter(Boolean).join('   ·   '),
    paragraphs,
    callout: input.signedNote || undefined,
    signLines: input.signedNote ? undefined : ['Patient Name', 'Patient Signature', 'Date', 'Dentist Signature'],
    contactLabel: 'Phone / WhatsApp',
  }
}

const btn: React.CSSProperties = {
  padding: '9px 14px', minHeight: 40, borderRadius: 10, fontWeight: 700, fontSize: 13,
  fontFamily: 'var(--font-body)', cursor: 'pointer', border: '1px solid #BFDBFE',
  background: '#EFF6FF', color: '#0B6FB8', whiteSpace: 'nowrap',
}

export default function BrandedConsentShare({ input, disabled, aiNote }: { input: ConsentSheetInput; disabled?: boolean; aiNote?: string | null }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  async function run(kind: 'share' | 'jpg' | 'pdf') {
    if (disabled || busy) return
    setBusy(kind); setMsg(null)
    try {
      const clinic = (await loadBranding()) || { name: 'Your Clinic', doctor: null, phone: null, address: null, logo: null }
      const canvas = await drawSheet(toContent(input), clinic, detectScript(`${input.title}\n${input.text}`))
      const base = input.fileBase.replace(/[^a-z0-9-]+/gi, '-').replace(/-+/g, '-').toLowerCase().slice(0, 60) || 'consent'
      if (kind === 'pdf') {
        downloadBlob(await canvasPdf(canvas), `${base}.pdf`)
      } else {
        const jpg = await canvasJpeg(canvas)
        if (kind === 'jpg') downloadBlob(jpg, `${base}.jpg`)
        else if (!(await shareFile(jpg, `${base}.jpg`, input.title))) {
          downloadBlob(jpg, `${base}.jpg`)
          setMsg('This browser cannot share pictures directly, so the picture was downloaded. Attach it in WhatsApp.')
        }
      }
    } catch {
      setMsg('Could not make the file. Please try again.')
    }
    setBusy(null)
  }

  const label = (k: string, text: string) => (busy === k ? 'Making…' : text)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => run('share')} disabled={disabled || !!busy} style={{ ...btn, opacity: disabled ? 0.5 : 1 }}>{label('share', '🖼 Share Picture')}</button>
        <button type="button" onClick={() => run('jpg')} disabled={disabled || !!busy} style={{ ...btn, opacity: disabled ? 0.5 : 1 }}>{label('jpg', '⬇ Download JPG')}</button>
        <button type="button" onClick={() => run('pdf')} disabled={disabled || !!busy} style={{ ...btn, opacity: disabled ? 0.5 : 1 }}>{label('pdf', '⬇ Download PDF')}</button>
      </div>
      {aiNote && (
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 8, padding: '8px 12px' }}>{aiNote}</p>
      )}
      {msg && <p style={{ margin: 0, fontSize: 12, color: '#475569' }}>{msg}</p>}
    </div>
  )
}
