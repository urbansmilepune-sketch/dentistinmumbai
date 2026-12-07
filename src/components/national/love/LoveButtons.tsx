'use client'

// Small client pieces for the batch-3 pages (mentors, corner, help), 6 Dec
// 2026. Each posts to its API and refreshes the page.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 40, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'var(--font-body)', textDecoration: 'none' }
export const primary: React.CSSProperties = { ...btn, background: '#1D4ED8', color: '#fff', border: 'none' }
export const field: React.CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid #CBD5E1', borderRadius: 10, padding: '10px 12px', fontSize: 14, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }

export function usePost() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function post(url: string, body: unknown): Promise<boolean> {
    if (busy) return false
    setBusy(true); setErr('')
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); return false }
      router.refresh()
      return true
    } catch { setErr('Network error. Please try again.'); return false } finally { setBusy(false) }
  }
  return { post, busy, err }
}

export function ErrLine({ err }: { err: string }) {
  return err ? <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div> : null
}

/** One button that posts a fixed body (Accept, Decline, Mark Solved ...). */
export function ActionButton({ url, body, label, kind = 'ghost', confirmText }: { url: string; body: unknown; label: string; kind?: 'ghost' | 'primary'; confirmText?: string }) {
  const { post, busy, err } = usePost()
  const [ask, setAsk] = useState(false)
  if (confirmText && ask) {
    return (
      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13, color: '#334155', flexWrap: 'wrap' }}>
        {confirmText}
        <button type="button" disabled={busy} style={btn} onClick={() => post(url, body)}>Yes</button>
        <button type="button" style={btn} onClick={() => setAsk(false)}>No</button>
        <ErrLine err={err} />
      </span>
    )
  }
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" disabled={busy} style={{ ...(kind === 'primary' ? primary : btn), opacity: busy ? 0.6 : 1 }} onClick={() => (confirmText ? setAsk(true) : post(url, body))}>{label}</button>
      <ErrLine err={err} />
    </span>
  )
}
