// Small display helpers (Indian time and rupees).

export function greeting(): string {
  // India time without relying on Intl time zones (works on every phone).
  const h = new Date(Date.now() + 5.5 * 3600 * 1000).getUTCHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** "14:00", "14:00:00" or "2:00 PM" → "HH:MM" (24 h); '' if unreadable. */
export function normSlot(t: string | null | undefined): string {
  const m = String(t ?? '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
  if (!m) return ''
  let h = parseInt(m[1], 10)
  const mer = (m[3] || '').toUpperCase()
  if (mer === 'PM' && h < 12) h += 12
  if (mer === 'AM' && h === 12) h = 0
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

/** Any stored time ("14:00", "14:00:00", "2:00 PM") → "2:00 PM". */
export function slot(t: string | null): string {
  if (!t) return ''
  const n = normSlot(t)
  if (!n) return t
  const [hh, mm] = n.split(':').map(Number)
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`
}

export function rupees(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`
  if (n >= 1000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return `₹${Math.round(n)}`
}
