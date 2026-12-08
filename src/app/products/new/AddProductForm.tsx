'use client'

// Find-or-add a product. While the dentist types the name we show products
// already listed, so they recommend the existing one instead of a copy.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

type Hit = { id: string; name: string; brand: string | null; category: string }

export default function AddProductForm({ categories }: { categories: Array<{ key: string; label: string }> }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const q = name.trim()
    if (q.length < 3) return
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(q)}`)
        const data = await res.json().catch(() => ({}))
        setHits(Array.isArray(data?.items) ? data.items : [])
      } catch { setHits([]) }
    }, 300)
    return () => clearTimeout(t)
  }, [name])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErr('')
    if (name.trim().length < 2) { setErr('Write the product name.'); return }
    if (!category) { setErr('Pick a category.'); return }
    setBusy(true)
    try {
      const res = await fetch('/api/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, brand, category }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.id) { setErr(data?.error || 'Could not add. Please try again.'); return }
      router.push(`/products/${data.id}?r=1`)
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 16, fontFamily: 'var(--font-body)', color: '#0F1923', background: '#fff' }
  const label: React.CSSProperties = { display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6, color: '#0F1923' }

  return (
    <form onSubmit={submit} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <label htmlFor="pn" style={label}>Product Name</label>
        <input id="pn" value={name} onChange={e => { setName(e.target.value); if (e.target.value.trim().length < 3) setHits([]) }} maxLength={80} placeholder="For example: a composite, apex locator, scanner" style={input} autoComplete="off" />
        {hits.length > 0 && (
          <div style={{ marginTop: 8, border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
            <div style={{ fontSize: 12.5, color: '#475569', padding: '8px 10px', background: '#F8FAFC' }}>Already listed? Tap it to recommend:</div>
            {hits.map(h => (
              <button key={h.id} type="button" onClick={() => router.push(`/products/${h.id}?r=1`)}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', border: 'none', borderTop: '1px solid #F1F5F9', background: '#fff', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: 14.5, color: '#0F1923' }}>
                <b>{h.name}</b>{h.brand ? <span style={{ color: '#64748B' }}> · {h.brand}</span> : null}
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <label htmlFor="pb" style={label}>Brand or company <span style={{ fontWeight: 400, color: '#64748B' }}>(if you know it)</span></label>
        <input id="pb" value={brand} onChange={e => setBrand(e.target.value)} maxLength={60} style={input} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="pc" style={label}>Category</label>
        <select id="pc" value={category} onChange={e => setCategory(e.target.value)} style={input}>
          <option value="">Pick One</option>
          {categories.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </div>
      {err && <div role="alert" style={{ fontSize: 13.5, color: '#991B1B' }}>{err}</div>}
      <button type="submit" disabled={busy} style={{ minHeight: 48, borderRadius: 10, border: 'none', background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 15.5, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Adding…' : 'Next: Write Your Recommendation'}
      </button>
    </form>
  )
}
