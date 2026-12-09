// Admin "Open Their Clinic Panel" (9 Dec 2026): shared pieces that are safe
// in the browser too (no crypto, no server imports).
//
// While the owner admin is inside a dentist's clinic panel, the browser holds
// the cookie below. Its payload says which access session it is, which
// dentist, the mode (view or edit) and when it ends. The server checks the
// signature (src/lib/adminView.ts); the browser only reads it to show the
// orange bar and to stop saving in View Only.

export const ADMIN_VIEW_COOKIE = 'dn_admin_view'
export const ADMIN_VIEW_MINUTES = 30

export type AdminViewMode = 'view' | 'edit'

export type AdminViewPayload = {
  a: string            // admin_clinic_access.id
  d: string            // dentist id
  m: AdminViewMode
  exp: number          // ms since epoch
  n: string            // dentist name, for the bar
  r: string            // reason, for the bar
}

function b64urlDecode(s: string): string {
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : ''
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad
  if (typeof atob === 'function') {
    const bin = atob(b64)
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  }
  return Buffer.from(b64, 'base64').toString('utf8')
}

/** Reads the payload WITHOUT checking the signature. Display only. */
export function peekAdminView(raw: string | null | undefined): AdminViewPayload | null {
  if (!raw) return null
  try {
    const body = decodeURIComponent(raw).split('.')[0]
    const p = JSON.parse(b64urlDecode(body)) as AdminViewPayload
    if (!p?.a || !p?.d || (p.m !== 'view' && p.m !== 'edit') || typeof p.exp !== 'number') return null
    return p
  } catch {
    return null
  }
}

/** Browser: the current admin-view payload from document.cookie, if any. */
export function browserAdminView(): AdminViewPayload | null {
  if (typeof document === 'undefined') return null
  const hit = document.cookie.split('; ').find(c => c.startsWith(ADMIN_VIEW_COOKIE + '='))
  return peekAdminView(hit ? hit.slice(ADMIN_VIEW_COOKIE.length + 1) : null)
}
