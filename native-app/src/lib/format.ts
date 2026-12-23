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

/** Time in a chat list or bubble: 9:32 am today, Mon this week, 3 Dec before that. */
export function chatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso), now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  const days = (now.getTime() - d.getTime()) / 86400000
  if (days < 6) return d.toLocaleDateString('en-IN', { weekday: 'short' })
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/** 5m, 3h, 2d, then a date. */
export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000))
  if (mins < 60) return `${Math.max(1, mins)}m`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/** "1 reply", "3 replies", "1 like", "0 likes". */
export function count(n: number | null | undefined, one: string, many = `${one}s`): string {
  const v = Number(n) || 0
  return `${v} ${v === 1 ? one : many}`
}
