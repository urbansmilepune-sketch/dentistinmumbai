'use client'

// Ask box for Ask DentistIn (/ask). With ?q= from the home card it asks
// straight away. Takes 10 to 25 seconds: two AI calls plus PubMed.

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function AskForm({ initial, examples }: { initial: string; examples: string[] }) {
  const router = useRouter()
  const [q, setQ] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const started = useRef(false)

  async function ask(text: string) {
    const question = text.trim()
    if (busy || question.length < 10) { if (question.length < 10) setErr('Write a little more (at least 10 characters).'); return }
    setBusy(true); setErr(null)
    try {
      const res = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.id) { setErr(data?.error || 'Something went wrong. Please try again.'); setBusy(false); return }
      router.push(`/ask/${data.id}`)
    } catch {
      setErr('Network error. Please try again.'); setBusy(false)
    }
  }

  useEffect(() => {
    if (initial && !started.current) { started.current = true; ask(initial) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <form onSubmit={e => { e.preventDefault(); ask(q) }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label htmlFor="ask-q" style={{ fontSize: 14, fontWeight: 700, color: '#0F1923' }}>Your clinical question</label>
        <textarea id="ask-q" value={q} onChange={e => setQ(e.target.value)} rows={3} maxLength={500} disabled={busy}
          placeholder="e.g. Are antibiotics needed for irreversible pulpitis without swelling?"
          style={{ width: '100%', fontSize: 16, padding: 12, borderRadius: 12, border: '1.5px solid #1D4ED8', fontFamily: 'var(--font-body)', resize: 'vertical', boxSizing: 'border-box' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="submit" disabled={busy} style={{ minHeight: 46, padding: '0 20px', borderRadius: 10, border: 'none', background: busy ? '#93A8E8' : '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'default' : 'pointer', fontFamily: 'var(--font-body)' }}>
            {busy ? 'Reading the research…' : 'Ask'}
          </button>
          <span style={{ fontSize: 12.5, color: '#64748B' }}>No patient names, phone numbers or photos.</span>
        </div>
        {busy && <p style={{ margin: 0, fontSize: 13.5, color: '#475569' }}>Searching PubMed and reading the abstracts. This takes 10 to 25 seconds.</p>}
        {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B', fontWeight: 600 }}>{err}</p>}
      </form>
      {!busy && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748B' }}>Try one</span>
          {examples.map(ex => (
            <button key={ex} type="button" onClick={() => { setQ(ex); ask(ex) }}
              style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', color: '#0F1923', fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
              {ex}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
