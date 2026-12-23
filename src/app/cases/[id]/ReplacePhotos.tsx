'use client'

// Owner-only, on a case admin sent back for new photos (1 Dec 2026,
// case-photo-privacy mockup screen 3): replace, remove or add photos, tick
// consent, send for review again. Uploads go through /api/cases/upload-photo.

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

type Photo = { id: string; url: string; kind: string }
const KIND: Record<string, string> = { before: 'Before', after: 'After', xray_before: 'X-Ray Before', xray_after: 'X-Ray After' }

async function upload(file: File, kind: string): Promise<string> {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('kind', kind)
  const res = await fetch('/api/cases/upload-photo', { method: 'POST', body: fd })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || !d?.url) throw new Error(d?.error || 'Upload failed')
  return d.url as string
}

export default function ReplacePhotos({ caseId, photos }: { caseId: string; photos: Photo[] }) {
  const router = useRouter()
  const [replaced, setReplaced] = useState<Record<string, string>>({})
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [added, setAdded] = useState<{ url: string; kind: string }[]>([])
  const [addKind, setAddKind] = useState('before')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const target = useRef<{ photoId: string | null; kind: string }>({ photoId: null, kind: 'before' })

  function pick(photoId: string | null, kind: string) {
    target.current = { photoId, kind }
    fileRef.current?.click()
  }

  async function onFile(file: File) {
    const { photoId, kind } = target.current
    setBusy(photoId || 'add'); setMsg('')
    try {
      const url = await upload(file, kind)
      if (photoId) {
        setReplaced(r => ({ ...r, [photoId]: url }))
        setRemoved(s => { const n = new Set(s); n.delete(photoId); return n })
      } else setAdded(a => [...a, { url, kind }])
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Upload failed') }
    setBusy(null)
  }

  const changed = Object.keys(replaced).length + removed.size + added.length > 0
  async function submit() {
    if (!changed) return setMsg('Replace or remove the photo that shows the patient first.')
    if (!consent) return setMsg('Tick the consent box first.')
    setBusy('submit'); setMsg('')
    const res = await fetch(`/api/cases/${caseId}/photos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        replace: Object.entries(replaced).map(([photo_id, url]) => ({ photo_id, url })),
        remove: [...removed],
        add: added,
        consent: true,
      }),
    })
    const d = await res.json().catch(() => ({}))
    setBusy(null)
    if (!res.ok || !d?.success) return setMsg(d?.error || 'Could not send, please try again.')
    router.refresh()
  }

  const btn = (primary = false): React.CSSProperties => ({
    minHeight: 40, padding: '0 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)',
    background: primary ? '#B91C1C' : '#fff', color: primary ? '#fff' : '#0F1923', border: primary ? 'none' : '1px solid #CBD5E1',
  })

  return (
    <div id="replace-photos" style={{ background: '#fff', border: '1px solid #FECACA', borderRadius: 14, padding: 16, marginBottom: 24 }}>
      <div style={{ fontWeight: 800, fontSize: 16, color: '#0F1923', marginBottom: 8 }}>Replace Photos</div>
      <div style={{ background: '#FEF3C7', color: '#78350F', borderRadius: 10, padding: '10px 12px', fontSize: 13, fontWeight: 600, lineHeight: 1.5, marginBottom: 12 }}>
        Keep patients unidentifiable: crop to the mouth or teeth, cover the eyes, and hide names or IDs on X-rays.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
        {photos.map(p => {
          const isRemoved = removed.has(p.id)
          const url = replaced[p.id] || p.url
          return (
            <div key={p.id} style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', opacity: isRemoved ? 0.45 : 1 }}>
              <img src={url} alt={KIND[p.kind] || p.kind} style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }} />
              <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>{KIND[p.kind] || p.kind}{replaced[p.id] ? ' · new ✓' : ''}{isRemoved ? ' · removed' : ''}</div>
                <button type="button" disabled={!!busy} onClick={() => pick(p.id, p.kind)} style={btn()}>{busy === p.id ? 'Uploading…' : 'Replace'}</button>
                <button type="button" disabled={!!busy} onClick={() => setRemoved(s => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n })} style={{ ...btn(), fontWeight: 600, color: '#64748B' }}>{isRemoved ? 'Keep' : 'Remove'}</button>
              </div>
            </div>
          )
        })}
        {added.map((a, i) => (
          <div key={a.url} style={{ border: '1px solid #BBF7D0', borderRadius: 10, overflow: 'hidden' }}>
            <img src={a.url} alt="" style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }} />
            <div style={{ padding: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>{KIND[a.kind]} · new</span>
              <button aria-label="Remove" type="button" onClick={() => setAdded(x => x.filter((_, j) => j !== i))} style={{ ...btn(), minHeight: 30, padding: '0 8px', fontSize: 12 }}>✕</button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
        <select value={addKind} onChange={e => setAddKind(e.target.value)} style={{ minHeight: 40, borderRadius: 10, border: '1px solid #CBD5E1', padding: '0 10px', fontSize: 16, fontFamily: 'var(--font-body)', background: '#fff' }}>
          {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button type="button" disabled={!!busy} onClick={() => pick(null, addKind)} style={btn()}>{busy === 'add' ? 'Uploading…' : '+ Add a Photo'}</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); if (fileRef.current) fileRef.current.value = '' }} />
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 14, fontSize: 14, lineHeight: 1.5, color: '#065F46', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 12, padding: 12 }}>
        <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }} />
        <span>I have the patient&apos;s consent (a parent&apos;s consent for a child), and no face, name or phone number is visible in any photo or X-ray.</span>
      </label>
      {msg && <div style={{ color: '#B91C1C', fontSize: 13, fontWeight: 600, marginTop: 10 }}>{msg}</div>}
      <button type="button" disabled={!!busy} onClick={submit} style={{ ...btn(true), marginTop: 12, minHeight: 46, width: '100%' }}>
        {busy === 'submit' ? 'Sending…' : 'Send for Review'}
      </button>
      <div style={{ fontSize: 12, color: '#64748B', marginTop: 6 }}>Our team checks it again, usually the same day. Replies and likes stay on the case.</div>
    </div>
  )
}
