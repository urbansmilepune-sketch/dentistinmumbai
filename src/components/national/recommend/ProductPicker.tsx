'use client'

// Pick a listed product to answer a "which product do you use?" question.
// Search runs on /api/products; "Not listed?" opens the add page.

import { useEffect, useState } from 'react'
import Link from 'next/link'

export type PickedProduct = { id: string; name: string; brand: string | null }

export default function ProductPicker({ category, value, onChange }: { category: string | null; value: PickedProduct | null; onChange: (p: PickedProduct | null) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<PickedProduct[]>([])

  useEffect(() => {
    if (value) return
    const term = q.trim()
    const t = setTimeout(async () => {
      try {
        const p = new URLSearchParams()
        if (term) p.set('q', term)
        if (category && !term) p.set('category', category)
        const res = await fetch(`/api/products?${p.toString()}`)
        const data = await res.json().catch(() => ({}))
        setHits(Array.isArray(data?.items) ? data.items : [])
      } catch { setHits([]) }
    }, term ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, category, value])

  if (value) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', border: '1px solid #095C99', background: '#EAF6FF', borderRadius: 10, fontSize: 14 }}>
        <span style={{ flex: 1, minWidth: 0 }}><b>{value.name}</b>{value.brand ? ` · ${value.brand}` : ''}</span>
        <button type="button" onClick={() => onChange(null)} style={{ border: 'none', background: 'none', color: '#475569', cursor: 'pointer', fontSize: 13, fontFamily: 'var(--font-body)' }}>Change</button>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor="pp-q" style={{ fontSize: 13, fontWeight: 700, color: '#0F1923' }}>Which product do you suggest? <span style={{ fontWeight: 400, color: '#64748B' }}>(optional)</span></label>
      <input id="pp-q" value={q} onChange={e => setQ(e.target.value)} placeholder="Search products" autoComplete="off"
        style={{ minHeight: 40, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 10px', fontSize: 16, fontFamily: 'var(--font-body)' }} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {hits.slice(0, 6).map(h => (
          <button key={h.id} type="button" onClick={() => onChange(h)}
            style={{ minHeight: 34, padding: '0 10px', borderRadius: 999, border: '1px solid #CBD5E1', background: '#fff', fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-body)', color: '#0F1923' }}>
            {h.name}{h.brand ? ` · ${h.brand}` : ''}
          </button>
        ))}
        <Link href="/products/new" style={{ minHeight: 34, display: 'inline-flex', alignItems: 'center', padding: '0 10px', borderRadius: 999, border: '1px dashed #CBD5E1', fontSize: 13, color: '#1D4ED8', textDecoration: 'none' }}>Not listed? Add it</Link>
      </div>
    </div>
  )
}
