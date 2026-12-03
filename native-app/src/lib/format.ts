// Small display helpers (Indian time and rupees).

export function greeting(): string {
  // India time without relying on Intl time zones (works on every phone).
  const h = new Date(Date.now() + 5.5 * 3600 * 1000).getUTCHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function slot(t: string | null): string {
  if (!t) return ''
  const [hh, mm] = t.split(':').map(Number)
  if (Number.isNaN(hh)) return t
  return `${((hh + 11) % 12) + 1}:${String(mm || 0).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`
}

export function rupees(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`
  if (n >= 1000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return `₹${Math.round(n)}`
}
