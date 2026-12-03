'use client'

// State Dental Council + registration number, for the verified badge.
// Used on /verify and inline on /ask when a dentist has no number on file.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function VerifyForm({ councils, initialCouncil, initialReg, next }: {
  councils: readonly string[]; initialCouncil: string; initialReg: string; next?: string
}) {
  const router = useRouter()
  const [council, setCouncil] = useState(initialCouncil)
  const [reg, setReg] = useState(initialReg)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setErr(null)
    try {
      const res = await fetch('/api/india/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ council, reg }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); setBusy(false); return }
      if (next) router.push(next)
      router.refresh()
    } catch {
      setErr('Network error. Please try again.'); setBusy(false)
    }
  }

  const input: React.CSSProperties = { width: '100%', minHeight: 46, padding: '0 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', background: '#fff', color: '#0F1923', fontFamily: 'var(--font-body)', boxSizing: 'border-box' }
  const label: React.CSSProperties = { fontSize: 13.5, fontWeight: 700, color: '#0F1923' }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={label}>State Dental Council</span>
        <select value={council} onChange={e => setCouncil(e.target.value)} required style={input}>
          <option value="">Choose Your State</option>
          {councils.map(c => <option key={c} value={c}>{c} State Dental Council</option>)}
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={label}>Registration Number</span>
        <input value={reg} onChange={e => setReg(e.target.value)} required maxLength={40} placeholder="As on your council certificate, e.g. A-12345" style={input} />
      </label>
      <button type="submit" disabled={busy} style={{ minHeight: 48, borderRadius: 10, border: 'none', background: busy ? '#93A8E8' : '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'default' : 'pointer', fontFamily: 'var(--font-body)' }}>
        {busy ? 'Saving…' : 'Submit for Verification'}
      </button>
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B', fontWeight: 600 }}>{err}</p>}
      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Our team checks the number with your State Dental Council register, usually within a day. You can use Ask DentistIn while we check.</p>
    </form>
  )
}
