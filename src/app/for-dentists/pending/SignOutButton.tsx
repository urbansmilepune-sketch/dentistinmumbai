'use client'

import { createClient } from '@/lib/supabase/client'

export default function SignOutButton() {
  async function signOut() {
    await createClient().auth.signOut()
    try { await fetch('/auth/signout', { method: 'POST' }) } catch {}
    window.location.href = '/for-dentists/login'
  }
  return (
    <button type="button" onClick={signOut} style={{ minHeight: 44, borderRadius: 12, background: '#fff', border: '1px solid #E2E8F0', color: '#0F172A', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Sign Out</button>
  )
}
