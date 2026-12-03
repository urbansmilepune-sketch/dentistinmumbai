'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function AskProductForm({ categories, initialCategory }: { categories: Array<{ key: string; label: string }>; initialCategory: string }) {
  const router = useRouter()
  const [category, setCategory] = useState(initialCategory)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErr('')
    if (!category) { setErr('Pick a category.'); return }
    if (text.trim().length < 10) { setErr('Write a little more (at least 10 characters).'); return }
    setBusy(true)
    try {
      const res = await fetch('/api/network-posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'question', body: text, productCategory: category }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not post. Please try again.'); return }
      router.push('/')
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid #CBD5E1', borderRadius: 10, padding: '10px 12px', fontSize: 16, fontFamily: 'var(--font-body)', color: '#0F1923', background: '#fff' }
  return (
    <form onSubmit={submit} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <label htmlFor="ac" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Category</label>
        <select id="ac" value={category} onChange={e => setCategory(e.target.value)} style={{ ...input, minHeight: 46 }}>
          <option value="">Pick One</option>
          {categories.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="at" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Your Question</label>
        <textarea id="at" value={text} onChange={e => setText(e.target.value)} maxLength={500} rows={4}
          placeholder="For example: Which apex locator do you trust? Budget under ₹25,000." style={{ ...input, resize: 'vertical' }} />
      </div>
      {err && <div role="alert" style={{ fontSize: 13.5, color: '#991B1B' }}>{err}</div>}
      <button type="submit" disabled={busy} style={{ minHeight: 48, borderRadius: 10, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15.5, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Posting…' : 'Ask Dentists Across India'}
      </button>
    </form>
  )
}
