'use client'

// Finish Your Profile for No Clinic Yet dentists and students on
// dentistinindia.in (9 Dec 2026, approved mockup GJ73Uyk8M89v2nmkBnwBtC).
// The score and checklist come from src/lib/profileScore.ts, the same number
// admin sees. Clinic owners keep their setup wizard bar.

import { useRef, useState } from 'react'
import Link from 'next/link'

interface Item { key: string; label: string; done: boolean }

// Where each missing item is fixed on the website.
const FIX: Record<string, { href: string; cta: string }> = {
  about: { href: '/professional/me/edit', cta: 'Write About You' },
  registration: { href: '/professional/me/edit', cta: 'Add Registration Number' },
  degree: { href: '/professional/me/edit', cta: 'Add Degree and Specialty' },
  college: { href: '/batch', cta: 'Add Your College' },
  course: { href: '/professional/me/edit', cta: 'Add Course and Year' },
  post: { href: '/cases/new', cta: 'Post Your First Case' },
}

export default function FinishProfileCard({ pct, kindLabel, items, note }: { pct: number; kindLabel: string; items: Item[]; note: string }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [photoDone, setPhotoDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const shown = items.map(i => (i.key === 'photo' && photoDone ? { ...i, done: true } : i))
  const score = shown.filter(i => i.done).length * 20
  if (pct >= 100) return null

  async function upload(file: File) {
    setBusy(true); setErr('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('type', 'profile')
      const r = await fetch('/api/cloudinary/upload', { method: 'POST', body: fd })
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'Upload failed')
      setPhotoDone(true)
    } catch (e) {
      setErr((e as Error).message || 'Upload failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const firstMissing = shown.find(i => !i.done)
  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid #F1F5F9', minHeight: 44, boxSizing: 'border-box', fontSize: 13.5, color: '#0F172A', textDecoration: 'none' }
  const tick = (done: boolean) => (
    <span aria-hidden="true" style={{ width: 22, height: 22, flex: 'none', borderRadius: 99, boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', ...(done ? { background: '#1877F2' } : { border: '2px solid #CBD5E1' }) }}>{done ? '✓' : ''}</span>
  )
  const plus = <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0F172A', background: '#EF8232', padding: '2px 8px', borderRadius: 6 }}>+20%</span>

  return (
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F172A' }}>Finish Your Profile</h2>
        <span style={{ fontWeight: 800, fontSize: 20, color: '#1877F2' }}>{score}%</span>
      </div>
      <div style={{ height: 8, borderRadius: 99, background: '#E2E8F0', overflow: 'hidden' }}>
        <div style={{ width: `${score}%`, height: '100%', background: '#1877F2', borderRadius: 99 }} />
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>{kindLabel} checklist. {note}</p>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} />
      <div>
        {shown.map(i => {
          if (i.done) return <div key={i.key} style={row}>{tick(true)}<span style={{ flex: 1 }}>{i.label}</span><span style={{ fontSize: 12, color: '#64748B' }}>20%</span></div>
          if (i.key === 'photo') {
            return (
              <button key={i.key} type="button" onClick={() => fileRef.current?.click()} disabled={busy}
                style={{ ...row, width: '100%', background: 'none', border: 'none', borderTop: '1px solid #F1F5F9', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', padding: '9px 0' }}>
                {tick(false)}<span style={{ flex: 1, fontWeight: 600 }}>{busy ? 'Uploading…' : 'Add a Photo'}</span>{plus}
              </button>
            )
          }
          const fix = FIX[i.key]
          return (
            <Link key={i.key} href={fix?.href || '/professional/me/edit'} style={row}>
              {tick(false)}<span style={{ flex: 1, fontWeight: 600 }}>{fix?.cta || i.label}</span>{plus}
            </Link>
          )
        })}
      </div>
      {err && <p role="alert" style={{ margin: 0, fontSize: 12.5, color: '#B91C1C' }}>{err}</p>}
      {firstMissing && firstMissing.key === 'photo' ? (
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
          style={{ minHeight: 46, border: 'none', borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' }}>
          {busy ? 'Uploading…' : 'Add a Photo'}
        </button>
      ) : firstMissing ? (
        <Link href={FIX[firstMissing.key]?.href || '/professional/me/edit'}
          style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 46, borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>
          {FIX[firstMissing.key]?.cta || firstMissing.label}
        </Link>
      ) : null}
    </section>
  )
}
