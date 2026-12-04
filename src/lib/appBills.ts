// Bill checks shared by the app's New Bill and Edit Bill routes (Phase 2, Dec 2026).

export const METHODS = new Set(['cash', 'upi', 'card', 'bank', 'other'])

export type BillInput = { items?: Array<{ name?: string; amount?: number; qty?: number }>; discount?: number; gst?: boolean; date?: string; notes?: string }

/** Checks and totals a bill the same way the dashboard does. */
export function billFromInput(b: BillInput | null): { error: string } | { items: Array<Record<string, unknown>>; subtotal: number; discount: number; gst: number; total: number } {
  const lines = (Array.isArray(b?.items) ? b!.items : []).slice(0, 30).map(i => ({
    name: String(i?.name || '').trim().slice(0, 120),
    unit: Math.round(Number(i?.amount) || 0),
    qty: Math.min(Math.max(Math.round(Number(i?.qty ?? 1) || 0), 0), 999),
  }))
  if (!lines.length) return { error: 'Add at least one item.' }
  if (lines.some(l => !l.name)) return { error: 'Type a name for each item.' }
  if (lines.some(l => !(l.unit > 0) || l.unit > 10_000_000)) return { error: 'Type an amount for each item.' }
  if (lines.some(l => !(l.qty > 0))) return { error: 'Each item needs a quantity of 1 or more.' }
  const items = lines.map(l => ({ treatment_name: l.name, description: l.name, quantity: l.qty, unit_price: l.unit, amount: l.unit * l.qty }))
  const subtotal = items.reduce((s, i) => s + i.amount, 0)
  const discount = Math.min(Math.max(Math.round(Number(b?.discount) || 0), 0), subtotal)
  const gst = b?.gst === true ? +((subtotal - discount) * 0.18).toFixed(2) : 0
  return { items, subtotal, discount, gst, total: subtotal - discount + gst }
}

export function istToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
