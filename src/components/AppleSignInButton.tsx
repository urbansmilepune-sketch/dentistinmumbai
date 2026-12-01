'use client'

// "Continue with Apple" (1 Dec 2026). Apple's App Store rule 4.8: an app
// that offers Google sign-in must also offer Sign in with Apple. Hidden
// until NEXT_PUBLIC_APPLE_LOGIN_ENABLED=true, which is set once the Apple
// provider is switched on in Supabase (see dentist-app/how-to-launch.md).
// Returns to /auth/callback like Google, which matches the dentist by email.

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export const appleLoginEnabled = process.env.NEXT_PUBLIC_APPLE_LOGIN_ENABLED === 'true'

export default function AppleSignInButton({ next, style }: { next?: string | null; style?: React.CSSProperties }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!appleLoginEnabled) return null

  async function go() {
    setErr(''); setBusy(true)
    if (next && next.startsWith('/') && !next.startsWith('//')) {
      document.cookie = `dentistin_next=${encodeURIComponent(next)}; path=/; max-age=600; samesite=lax; secure`
    }
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'apple',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) { setErr('Apple sign-in failed. Please try again.'); setBusy(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button type="button" onClick={go} disabled={busy}
        style={{ width: '100%', minHeight: 46, borderRadius: 10, border: 'none', background: '#000', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-body)', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.7 : 1, ...style }}>
        <svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true"><path d="M13.2 9.6c0-2 1.6-2.9 1.7-3-1-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7s-1.6-.7-2.6-.7C5 5 3.7 5.8 3 7.1c-1.5 2.6-.4 6.4 1 8.5.7 1 1.5 2.2 2.6 2.1 1 0 1.4-.7 2.7-.7s1.6.7 2.7.7c1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4 0 0-2.4-.9-2.4-3.7zM11.1 3.5c.6-.7 1-1.7.9-2.7-.8 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6.9.1 1.9-.5 2.5-1.2z"/></svg>
        {busy ? 'Redirecting…' : 'Continue with Apple'}
      </button>
      <span style={{ fontSize: 12, color: '#64748B', textAlign: 'center' }}>Choose &ldquo;Share My Email&rdquo; so we can find your clinic.</span>
      {err && <span role="alert" style={{ fontSize: 12.5, color: '#991B1B', textAlign: 'center' }}>{err}</span>}
    </div>
  )
}
