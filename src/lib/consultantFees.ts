// Consultant fees (3 Dec 2026, mockup approved by Ashish): client-safe types,
// presets and the fee maths shared by the website, the server and (as a copy
// in native-app/src/lib/consultantFees.ts) the phone app. Keep them in step.
//
// A fee is either fixed (₹ per tooth / implant / site / case / visit) or a
// percentage of what the GP clinic charges the patient. The visit charge is
// optional (null = none). Amount null = "Ask".

export type FeeType = 'fixed' | 'percent'

export interface Fee { name: string; type: FeeType; amount: number | null; unit: string }

/** One treatment on a request. `amount` is the consultant's current fee, `ask` the GP's. */
export interface FeeLine extends Fee { qty: number; patient_fee: number | null; ask?: number | null }

export const FEE_UNITS = ['per tooth', 'per implant', 'per site', 'per case', 'per visit'] as const

export const MAX_FEES = 20
export const MAX_ROUNDS = 3

// Starting fees per specialty (sample Pune numbers; the consultant edits them).
const P = (name: string, unit: string, amount: number, type: FeeType = 'fixed'): Fee => ({ name, unit, amount, type })
export const FEE_PRESETS: Record<string, Fee[]> = {
  endodontics: [P('RCT, front tooth', 'per tooth', 2000), P('RCT, premolar', 'per tooth', 2500), P('RCT, molar', 'per tooth', 3500), P('Retreatment', 'per tooth', 50, 'percent'), P('Broken file removal', 'per tooth', 2500), P('Apicoectomy', 'per tooth', 6000)],
  implants: [P('Implant placement', 'per implant', 40, 'percent'), P('Sinus lift', 'per site', 15000), P('Bone graft', 'per site', 6000), P('Second stage + healing cap', 'per implant', 2000)],
  orthodontics: [P('Metal braces', 'per case', 50, 'percent'), P('Ceramic braces', 'per case', 50, 'percent'), P('Aligner case', 'per case', 40, 'percent'), P('Monthly adjustment visit', 'per visit', 800)],
  'oral-surgery': [P('Impacted wisdom tooth', 'per tooth', 4000), P('Surgical extraction', 'per tooth', 2000), P('Frenectomy', 'per case', 3000), P('Biopsy', 'per case', 3500)],
  periodontics: [P('Flap surgery', 'per site', 5000), P('Gum graft', 'per site', 7000), P('Crown lengthening', 'per tooth', 4000)],
  pediatric: [P('Pulpectomy', 'per tooth', 1500), P('Stainless steel crown', 'per tooth', 1500), P('Space maintainer', 'per case', 2500)],
}

export function presetsFor(specialties: string[]): Fee[] {
  const out: Fee[] = []
  for (const s of specialties) for (const f of FEE_PRESETS[s] || []) if (!out.some(o => o.name === f.name)) out.push(f)
  return out.slice(0, MAX_FEES)
}

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

/** "₹3,500" or "50%" or "Ask". */
export function feeLabel(f: Pick<Fee, 'type' | 'amount'>, value: number | null = f.amount): string {
  if (value == null) return 'Ask'
  return f.type === 'percent' ? `${value}%` : inr(value)
}

/** "per tooth" or "of the patient fee". */
export function feeUnitLabel(f: Pick<Fee, 'type' | 'unit'>): string {
  return f.type === 'percent' ? 'of the patient fee' : f.unit
}

/** What one line costs the GP at a given fee (₹ or %). */
export function lineCost(l: Pick<FeeLine, 'type' | 'qty' | 'patient_fee'>, value: number | null): number {
  if (value == null || !l.qty) return 0
  if (l.type === 'percent') return Math.round(((l.patient_fee || 0) * value) / 100) * l.qty
  return value * l.qty
}

export function linesTotal(lines: FeeLine[], pick: (l: FeeLine) => number | null, visit: number | null): number {
  const sum = lines.reduce((a, l) => a + lineCost(l, pick(l)), 0)
  return sum + (lines.some(l => l.qty) && visit ? visit : 0)
}

/** True when some picked line has no fee yet ("+ ask"). */
export function hasAsk(lines: FeeLine[]): boolean {
  return lines.some(l => l.qty > 0 && l.amount == null)
}

const int = (v: unknown, max: number): number | null => {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), max) : null
}
export const cleanAmount = (type: FeeType, v: unknown): number | null => int(v, type === 'percent' ? 100 : 500000)
export const cleanRupees = (v: unknown, max = 1000000): number | null => int(v, max)

/** A consultant's fee list from untrusted input. */
export function cleanFees(raw: unknown): Fee[] {
  const out: Fee[] = []
  for (const f of (Array.isArray(raw) ? raw : []).slice(0, MAX_FEES) as Array<Record<string, unknown>>) {
    const name = String(f?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!name || out.some(o => o.name.toLowerCase() === name.toLowerCase())) continue
    const type: FeeType = f?.type === 'percent' ? 'percent' : 'fixed'
    const unit = (FEE_UNITS as readonly string[]).includes(String(f?.unit)) ? String(f.unit) : 'per tooth'
    out.push({ name, type, amount: cleanAmount(type, f?.amount), unit })
  }
  return out
}
