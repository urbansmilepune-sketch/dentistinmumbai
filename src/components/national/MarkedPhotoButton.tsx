'use client'

// "Save or Share Photo" under a posted photo (9 Dec 2026). Gets the photo
// with the dentistIN mark and link in the corner (src/lib/photoMark.tsx),
// then opens the phone's share sheet (Save Image, WhatsApp...), or saves
// the picture on a computer. src is the photoMark source, e.g. case:<id>.

import { useState } from 'react'

export default function MarkedPhotoButton({ src, label = 'Save or Share Photo' }: { src: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')

  async function onClick() {
    setState('busy')
    setError('')
    try {
      const res = await fetch(`/api/photo-mark?src=${encodeURIComponent(src)}`)
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error((j as { error?: string }).error || 'This photo could not be prepared.')
      }
      const blob = await res.blob()
      const name = `dentistin-${src.split(':')[0]}-${(src.split(':')[1] || '').slice(0, 8)}.png`
      const file = new File([blob], name, { type: 'image/png' })
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] })
          setState('idle')
          return
        } catch (e) {
          if ((e as Error)?.name === 'AbortError') { setState('idle'); return }
        }
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setState('saved')
      window.setTimeout(() => setState('idle'), 3000)
    } catch (e) {
      setError((e as Error).message)
      setState('error')
    }
  }

  return (
    <div style={{ marginTop: 8 }}>
      <button
        type="button"
        onClick={onClick}
        disabled={state === 'busy'}
        style={{ minHeight: 36, padding: '0 12px', borderRadius: 999, border: '1px solid #1877F2', background: '#fff', color: '#1877F2', fontSize: 13, fontWeight: 700, cursor: state === 'busy' ? 'wait' : 'pointer' }}
      >
        {state === 'busy' ? 'Preparing…' : state === 'saved' ? 'Saved ✓' : label}
      </button>
      {state === 'error' && <div role="alert" style={{ fontSize: 12, color: '#B91C1C', marginTop: 6 }}>{error}</div>}
    </div>
  )
}
