// Date ranges and payment-method labels for the app's Reports screen
// (Phase 3, Dec 2026). Mirrors the website's analytics/ReportsView.tsx.
import { istToday } from './appBills'

export type RangeKey = 'today' | 'week' | 'month' | 'last_month'
export const RANGES: RangeKey[] = ['today', 'week', 'month', 'last_month']

const pad = (n: number) => String(n).padStart(2, '0')
function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days, 12)).toISOString().slice(0, 10)
}

/** Inclusive from/to dates in IST, the same as the website's ranges. */
export function rangeBounds(range: RangeKey): { from: string; to: string } {
  const today = istToday()
  const [y, m, d] = today.split('-').map(Number)
  if (range === 'today') return { from: today, to: today }
  if (range === 'week') {
    const dow = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() || 7
    const from = addDays(today, -(dow - 1))
    return { from, to: addDays(from, 6) }
  }
  if (range === 'month') {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` }
  }
  const ly = m === 1 ? y - 1 : y
  const lm = m === 1 ? 12 : m - 1
  const last = new Date(Date.UTC(ly, lm, 0)).getUTCDate()
  return { from: `${ly}-${pad(lm)}-01`, to: `${ly}-${pad(lm)}-${pad(last)}` }
}

/** Every date from..to inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 62; d = addDays(d, 1)) out.push(d)
  return out
}

/** App bills store cash/upi/card/bank/other; older website bills store Cash/UPI/Card/Online. */
export function methodLabel(m: string | null | undefined): string {
  const k = String(m || '').toLowerCase()
  if (k === 'cash') return 'Cash'
  if (k === 'upi') return 'UPI'
  if (k === 'card') return 'Card'
  if (k === 'bank' || k === 'online' || k === 'bank_transfer') return 'Bank / Online'
  return 'Other'
}
