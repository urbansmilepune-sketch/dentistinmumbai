'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const input: React.CSSProperties = { width: '100%', minHeight: 46, padding: '0 12px', border: '1px solid #CBD5E1', borderRadius: 10, fontSize: 16, fontFamily: 'var(--font-body)', color: '#0F1923', background: '#fff' }

export default function DeleteAccountForm({ name, email }: { name: string; email: string }) {
  const [confirm, setConfirm] = useState('')
  const [reason, setReason] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState('')
  const ready = confirm.trim().toUpperCase() === 'DELETE'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ready || state === 'busy') return
    setState('busy'); setErr('')
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm, reason }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) { setErr(data?.error || 'Something went wrong. Please try again.'); setState('idle'); return }
      // Sign out everywhere on this device, same as the dashboard's Log out.
      try { await createClient().auth.signOut() } catch {}
      try { await fetch('/auth/signout', { method: 'POST' }) } catch {}
      setState('done')
    } catch { setErr('Network error. Please try again.'); setState('idle') }
  }

  if (state === 'done') {
    return (
      <div role="status" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 14, padding: 18, color: '#14532D', fontSize: 14.5, lineHeight: 1.6 }}>
        <b style={{ display: 'block', fontSize: 16, marginBottom: 4 }}>Your account is being deleted</b>
        Your network content is gone and you are signed out. We&apos;ll email {email} within 7 days about your clinic records.
      </div>
    )
  }

  return (
    <form onSubmit={submit} style={{ background: '#fff', border: '1px solid #FECACA', borderRadius: 14, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p style={{ margin: 0, fontSize: 14.5, color: '#334155' }}>Signed in as <b>{name}</b> ({email}).</p>
      <label htmlFor="del-reason" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Why are you leaving? (optional)</label>
      <textarea id="del-reason" value={reason} onChange={e => setReason(e.target.value)} rows={2} maxLength={1000} style={{ ...input, padding: 10, minHeight: 64, resize: 'vertical' }} />
      <label htmlFor="del-confirm" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Type DELETE to Confirm</label>
      <input id="del-confirm" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" style={input} />
      {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
      <button type="submit" disabled={!ready || state === 'busy'} style={{ minHeight: 48, borderRadius: 10, border: 'none', background: '#DC2626', color: '#fff', fontWeight: 700, fontSize: 15, fontFamily: 'var(--font-body)', cursor: ready ? 'pointer' : 'not-allowed', opacity: ready && state !== 'busy' ? 1 : 0.5 }}>
        {state === 'busy' ? 'Deleting…' : 'Delete My Account'}
      </button>
      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>This can&apos;t be undone.</p>
    </form>
  )
}
