// Client-safe constants and formatters for the visiting-consultant pages
// (server logic lives in src/lib/consultants.ts).

export const CONSULTANT_SPECIALTIES = [
  { slug: 'endodontics', short: 'Endo', label: 'Endodontist' },
  { slug: 'implants', short: 'Implants', label: 'Implantologist' },
  { slug: 'orthodontics', short: 'Ortho', label: 'Orthodontist' },
  { slug: 'oral-surgery', short: 'Oral surgery', label: 'Oral surgeon' },
  { slug: 'periodontics', short: 'Perio', label: 'Periodontist' },
  { slug: 'pediatric', short: 'Kids', label: 'Pedodontist' },
] as const

export function specialtyLabel(slug: string): string {
  return CONSULTANT_SPECIALTIES.find(s => s.slug === slug)?.label || slug
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "16:00" → "4 PM", "16:30" → "4:30 PM". */
export function fmtTime(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim())
  if (!m) return String(t || '')
  const h = Number(m[1]), min = m[2]
  const h12 = ((h + 11) % 12) + 1
  return `${h12}${min === '00' ? '' : `:${min}`} ${h < 12 ? 'AM' : 'PM'}`
}

/** "16:00","20:00" → "4–8 PM"; "11:00","15:00" → "11 AM–3 PM". */
export function fmtWindow(start: string, end: string): string {
  const a = fmtTime(start), b = fmtTime(end)
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`
}

/** "2026-12-04" → "Fri 4 Dec". */
export function fmtDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}`
}
