'use client'

// Admin "Cover eyes" editor (1 Dec 2026, case-photo-privacy mockup screen 2).
// Pick a photo, drag/stretch black bars over the eyes, save. The covered
// copy is drawn from the ORIGINAL photo, so the original is never lost and
// re-editing always starts clean. See /api/admin/cases/photo.

import { useEffect, useRef, useState } from 'react'

type Box = { x: number; y: number; w: number; h: number }
export type CoverPhoto = { id: string; url: string; kind: string; display_order?: number }

const KIND: Record<string, string> = { before: 'Before', after: 'After', xray_before: 'X-Ray Before', xray_after: 'X-Ray After' }
const NEW_BAR: Box = { x: 0.22, y: 0.3, w: 0.56, h: 0.1 }

async function drawCovered(url: string, boxes: Box[]): Promise<Blob> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  // Fresh URL so a cached non-CORS copy (list thumbnails) can't taint the canvas.
  img.src = url + (url.includes('?') ? '&' : '?') + 'cover=1'
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth; c.height = img.naturalHeight
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas not available')
  ctx.drawImage(img, 0, 0)
  ctx.fillStyle = '#000'
  for (const b of boxes) ctx.fillRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height)
  return await new Promise<Blob>((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('Could not save image'))), 'image/jpeg', 0.92))
}

export default function CoverEyesModal({ title, photos, onClose, onSaved, onToast }: {
  title: string
  photos: CoverPhoto[]
  onClose: () => void
  onSaved: (photoId: string, url: string) => void
  onToast: (variant: 'success' | 'error' | 'info', message: string) => void
}) {
  const sorted = [...photos].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
  const [idx, setIdx] = useState(0)
  const photo = sorted[idx]
  const [original, setOriginal] = useState<string | null>(null)
  const [covered, setCovered] = useState(false)
  const [boxes, setBoxes] = useState<Box[]>([])
  const [history, setHistory] = useState<Box[][]>([])
  const [active, setActive] = useState(0)
  const [showOriginal, setShowOriginal] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ i: number; mode: 'move' | 'size'; sx: number; sy: number; start: Box } | null>(null)

  const photoId = photo?.id
  const photoUrl = photo?.url
  function choose(i: number) {
    if (i === idx) return
    setIdx(i); setLoading(true); setErr(''); setShowOriginal(false); setHistory([])
  }

  useEffect(() => {
    if (!photoId) return
    let live = true
    fetch(`/api/admin/cases/photo?photo_id=${encodeURIComponent(photoId)}`)
      .then(r => r.json().then(d => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return
        if (!ok) { setErr(d?.error || 'Could not load photo'); setOriginal(photoUrl || null); setBoxes([NEW_BAR]); setCovered(false) }
        else { setOriginal(d.original); setCovered(!!d.covered); setBoxes(d.boxes?.length ? d.boxes : [NEW_BAR]) }
        setActive(0); setLoading(false)
      })
      .catch(() => { if (live) { setErr('Network error'); setLoading(false) } })
    return () => { live = false }
    // Only reload when a different photo is picked, not when a save updates its URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoId])

  function commit(next: Box[]) { setHistory(h => [...h.slice(-19), boxes]); setBoxes(next) }

  function onDown(e: React.PointerEvent, i: number, mode: 'move' | 'size') {
    e.stopPropagation(); e.preventDefault()
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    setActive(i)
    setHistory(h => [...h.slice(-19), boxes])
    drag.current = { i, mode, sx: e.clientX, sy: e.clientY, start: { ...boxes[i] } }
  }
  function onMove(e: React.PointerEvent) {
    const d = drag.current, f = frame.current
    if (!d || !f) return
    const r = f.getBoundingClientRect()
    const dx = (e.clientX - d.sx) / r.width, dy = (e.clientY - d.sy) / r.height
    const s = d.start
    const b = d.mode === 'move'
      ? { ...s, x: Math.min(1 - s.w, Math.max(0, s.x + dx)), y: Math.min(1 - s.h, Math.max(0, s.y + dy)) }
      : { ...s, w: Math.min(1 - s.x, Math.max(0.03, s.w + dx)), h: Math.min(1 - s.y, Math.max(0.02, s.h + dy)) }
    setBoxes(bs => bs.map((x, j) => (j === d.i ? b : x)))
  }
  function onUp() { drag.current = null }

  async function save() {
    if (!photo || !original || !boxes.length) return
    setBusy(true); setErr('')
    try {
      const blob = await drawCovered(original, boxes)
      const fd = new FormData()
      fd.append('photo_id', photo.id)
      fd.append('file', new File([blob], 'covered.jpg', { type: 'image/jpeg' }))
      fd.append('boxes', JSON.stringify(boxes))
      const res = await fetch('/api/admin/cases/photo', { method: 'POST', body: fd })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.url) throw new Error(d?.error || 'Could not save')
      setCovered(true)
      onSaved(photo.id, d.url)
      onToast('success', 'Covered photo saved. The case now shows it everywhere.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save')
    }
    setBusy(false)
  }

  async function restore() {
    if (!photo) return
    setBusy(true); setErr('')
    const res = await fetch('/api/admin/cases/photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ photo_id: photo.id, action: 'restore' }) })
    const d = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok || !d?.url) { setErr(d?.error || 'Could not restore'); return }
    setCovered(false); setBoxes([NEW_BAR])
    onSaved(photo.id, d.url)
    onToast('success', 'Original photo is back on the case.')
  }

  const btn = (bg: string, fg: string, border = 'transparent'): React.CSSProperties => ({ padding: '8px 12px', minHeight: 36, background: bg, color: fg, border: `1px solid ${border}`, borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)' })

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 520, maxHeight: '94vh', overflowY: 'auto', padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', marginBottom: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 16, color: '#0F172A' }}>Cover Eyes</div>
            <div style={{ fontSize: 12, color: '#64748B' }}>{title}</div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ ...btn('#F1F5F9', '#475569'), padding: '4px 10px' }}>✕</button>
        </div>

        {sorted.length > 1 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 10 }}>
            {sorted.map((p, i) => (
              <button key={p.id} onClick={() => choose(i)} style={{ flex: 'none', padding: 0, border: i === idx ? '2px solid #0F172A' : '2px solid transparent', borderRadius: 8, background: 'none', cursor: 'pointer' }}>
                <img src={p.url} alt={KIND[p.kind] || p.kind} style={{ width: 64, height: 48, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
              </button>
            ))}
          </div>
        )}
        <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>
          {KIND[photo?.kind || ''] || photo?.kind} · photo {idx + 1} of {sorted.length}{covered ? ' · covered copy is live' : ''}
        </div>

        {loading || !original ? (
          <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', background: '#F1F5F9', borderRadius: 12 }}>Loading…</div>
        ) : (
          <div ref={frame} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', touchAction: 'none', userSelect: 'none', background: '#0F172A' }}>
            <img src={original} alt="" draggable={false} crossOrigin="anonymous" style={{ display: 'block', width: '100%', height: 'auto', maxHeight: '60vh', objectFit: 'contain' }} />
            {!showOriginal && boxes.map((b, i) => (
              <div key={i} onPointerDown={e => onDown(e, i, 'move')}
                style={{ position: 'absolute', left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, background: '#000', cursor: 'grab', outline: i === active ? '2px dashed #38BDF8' : 'none', outlineOffset: 2 }}>
                <span onPointerDown={e => onDown(e, i, 'size')} aria-label="Resize"
                  style={{ position: 'absolute', right: -8, bottom: -8, width: 18, height: 18, borderRadius: '50%', background: '#38BDF8', border: '2px solid #fff', cursor: 'nwse-resize' }} />
              </div>
            ))}
          </div>
        )}

        <div style={{ fontSize: 12, color: '#64748B', margin: '8px 0' }}>Drag a bar to move it, drag the blue dot to stretch it. The original photo is kept and can be put back.</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button disabled={busy || loading} onClick={save} style={btn('#DCFCE7', '#166534', '#BBF7D0')}>{busy ? 'Saving…' : 'Save Covered Photo'}</button>
          <button disabled={busy} onClick={() => { commit([...boxes, { ...NEW_BAR, y: Math.min(0.85, NEW_BAR.y + 0.12 * boxes.length) }]); setActive(boxes.length) }} style={btn('#fff', '#0F172A', '#E2E8F0')}>Add Another Bar</button>
          <button disabled={busy || boxes.length < 2} onClick={() => { commit(boxes.filter((_, i) => i !== active)); setActive(0) }} style={btn('#fff', '#0F172A', '#E2E8F0')}>Remove Bar</button>
          <button disabled={busy || !history.length} onClick={() => { setBoxes(history[history.length - 1]); setHistory(h => h.slice(0, -1)) }} style={btn('#fff', '#0F172A', '#E2E8F0')}>Undo</button>
          <button onClick={() => setShowOriginal(s => !s)} style={btn(showOriginal ? '#0F172A' : '#fff', showOriginal ? '#fff' : '#0F172A', '#E2E8F0')}>{showOriginal ? 'Show Bars' : 'Show Original'}</button>
          {covered && <button disabled={busy} onClick={restore} style={btn('#FEF3C7', '#78350F', '#FDE68A')}>Put Original Back</button>}
        </div>
        {err && <div style={{ color: '#B91C1C', fontSize: 13, fontWeight: 600, marginTop: 10 }}>{err}</div>}
      </div>
    </div>
  )
}
