'use client'

// Admin "Products" tab (recommendations step 2, 3 Dec 2026): the product
// list dentists add to. Merge duplicates (their recommendations move to the
// product you keep), fix a name, or hide junk.

import { useCallback, useEffect, useMemo, useState } from 'react'

type Row = { id: string; name: string; brand: string | null; category: string; status: string; created_at: string; recs: number; added_by: { name: string; slug: string } | null }

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }
const btn = (kind: 'ok' | 'plain' | 'no'): React.CSSProperties => ({
  minHeight: 36, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  border: kind === 'ok' ? '1px solid #047857' : '1px solid #CBD5E1', background: kind === 'ok' ? '#047857' : '#fff',
  color: kind === 'ok' ? '#fff' : kind === 'no' ? '#B91C1C' : '#0F1923',
})
const input: React.CSSProperties = { minHeight: 36, border: '1px solid #CBD5E1', borderRadius: 8, padding: '0 10px', fontSize: 14, fontFamily: 'inherit', minWidth: 0 }

const CATS = ['restorative', 'endodontics', 'implants', 'orthodontics', 'prosthodontics', 'perio-surgery', 'equipment', 'imaging', 'infection-control', 'software', 'other']

export default function ProductsTab() {
  const [rows, setRows] = useState<Row[]>([])
  const [sqlRun, setSqlRun] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [merging, setMerging] = useState<string | null>(null)
  const [keepId, setKeepId] = useState('')
  const [editing, setEditing] = useState<Row | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await fetch('/api/admin/products')
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not load')
      setSqlRun(data.sql_run !== false)
      setRows(data.products || [])
    } catch (e) { setError((e as Error).message || 'Could not load') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  async function act(body: Record<string, unknown>) {
    setBusy(String(body.id)); setError(null)
    try {
      const res = await fetch('/api/admin/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Could not save')
      setMerging(null); setKeepId(''); setEditing(null)
      await load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? rows.filter(r => `${r.name} ${r.brand || ''}`.toLowerCase().includes(t)) : rows
  }, [rows, q])
  const live = rows.filter(r => r.status === 'live')

  if (!sqlRun) return <div style={card}>Products open after you run recommendations/2-products-run-in-supabase.sql in Supabase.</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Products</h1>
        <p style={{ color: '#475569', margin: '4px 0 0', fontSize: 14 }}>{live.length} live. Dentists add these when they recommend one. Merge duplicates so recommendations add up on one product.</p>
      </div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or brand" style={{ ...input, minHeight: 42 }} />
      {error && <div role="alert" style={{ color: '#B91C1C', fontSize: 14 }}>{error}</div>}
      {loading ? <div>Loading…</div> : shown.length === 0 ? <div style={card}>No products yet.</div> : shown.map(r => (
        <div key={r.id} style={{ ...card, opacity: r.status === 'hidden' ? 0.6 : 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <b>{r.name}</b>{r.brand ? ` · ${r.brand}` : ''} <span style={{ color: '#64748B', fontSize: 13 }}>({r.category})</span>
              <div style={{ fontSize: 12.5, color: '#64748B' }}>
                {r.recs} recommendation{r.recs === 1 ? '' : 's'} · added {new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{r.added_by ? ` by ${r.added_by.name}` : ''}{r.status === 'hidden' ? ' · hidden' : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" style={btn('plain')} disabled={!!busy} onClick={() => setEditing(r)}>Edit</button>
              {r.status === 'live' && <button type="button" style={btn('plain')} disabled={!!busy} onClick={() => { setMerging(r.id); setKeepId('') }}>Merge Into…</button>}
              <button type="button" style={btn(r.status === 'live' ? 'no' : 'ok')} disabled={!!busy} onClick={() => act({ id: r.id, action: r.status === 'live' ? 'hide' : 'show' })}>{r.status === 'live' ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          {merging === r.id && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 13 }}>Keep:</span>
              <select value={keepId} onChange={e => setKeepId(e.target.value)} style={{ ...input, flex: 1 }}>
                <option value="">Pick the Product to Keep</option>
                {live.filter(o => o.id !== r.id).map(o => <option key={o.id} value={o.id}>{o.name}{o.brand ? ` · ${o.brand}` : ''} ({o.recs})</option>)}
              </select>
              <button type="button" style={btn('ok')} disabled={!keepId || !!busy} onClick={() => act({ id: r.id, action: 'merge', keepId })}>Merge</button>
              <button type="button" style={btn('plain')} onClick={() => setMerging(null)}>Cancel</button>
            </div>
          )}
          {editing?.id === r.id && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input aria-label="Name" value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} style={{ ...input, flex: 2 }} />
              <input aria-label="Brand" value={editing.brand || ''} onChange={e => setEditing({ ...editing, brand: e.target.value })} placeholder="Brand" style={{ ...input, flex: 1 }} />
              <select aria-label="Category" value={editing.category} onChange={e => setEditing({ ...editing, category: e.target.value })} style={input}>
                {CATS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <button type="button" style={btn('ok')} disabled={!!busy} onClick={() => act({ id: r.id, action: 'edit', name: editing.name, brand: editing.brand, category: editing.category })}>Save</button>
              <button type="button" style={btn('plain')} onClick={() => setEditing(null)}>Cancel</button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
