// Browser side of signup attribution: remember the ?ref= code (an invite
// code like K7QM2XP, or a campaign code like IG-PUNE-W1) for 30 days and read
// it back when the dentist registers or claims later. localStorage only;
// failures are ignored (private mode etc.) because the code also travels in
// the ?ref= link itself.
//
// First touch wins: while a saved code is less than 30 days old, a later
// ?ref= link does not replace it, so the channel that first brought the
// dentist gets the credit. After 30 days the next code is saved fresh.

const KEY = 'dentistin_invite'
const DAYS_30 = 30 * 24 * 60 * 60 * 1000

function clean(code: string | null | undefined): string | null {
  const c = (code || '').trim().slice(0, 64)
  return c.length > 0 ? c : null
}

export function rememberInvite(code: string): void {
  const c = clean(code)
  if (!c) return
  if (recallInvite()) return
  try { localStorage.setItem(KEY, JSON.stringify({ code: c, at: Date.now() })) } catch { /* ignore */ }
}

export function recallInvite(): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as { code?: string; at?: number }
    if (!v.code || !v.at || Date.now() - v.at > DAYS_30) return null
    return v.code
  } catch {
    return null
  }
}

/** Saves this page's ?ref= (first touch only) and returns the code to send. */
export function captureRef(): string | null {
  let fromUrl: string | null = null
  try { fromUrl = clean(new URLSearchParams(window.location.search).get('ref')) } catch { /* ignore */ }
  if (fromUrl) rememberInvite(fromUrl)
  return recallInvite() || fromUrl
}
