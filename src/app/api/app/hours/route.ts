// /api/app/hours  (React Native app, Dec 2026)
// GET  → the clinic's working hours (every day filled in, like the dashboard).
// POST { hours } → save them. Same dentists.working_hours column and shape as
// the dashboard's Working hours page, through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const DEFAULT: Record<string, DayRow> = Object.fromEntries(DAYS.map(k => [k, {
  is_open: k !== 'sun', open_time: '09:00', close_time: k === 'sat' || k === 'sun' ? '14:00' : '19:00',
  has_break: false, break_start: '13:00', break_end: '14:00',
}]))
type DayRow = { is_open: boolean; open_time: string; close_time: string; has_break: boolean; break_start: string; break_end: string }
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const { data, error } = await c.supabase.from('dentists').select('working_hours').eq('id', c.dentist.id).maybeSingle()
  if (error) return fail('Could not load your hours. Please try again.', 500)
  const saved = (data?.working_hours || {}) as Record<string, Partial<DayRow>>
  const hours = Object.fromEntries(DAYS.map(k => [k, { ...DEFAULT[k], ...(saved[k] || {}) }]))
  return NextResponse.json({ hours }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const b = await request.json().catch(() => null) as { hours?: Record<string, Partial<DayRow>> } | null
  const out: Record<string, DayRow> = {}
  for (const k of DAYS) {
    const d = { ...DEFAULT[k], ...(b?.hours?.[k] || {}) }
    const row: DayRow = {
      is_open: d.is_open === true, has_break: d.has_break === true,
      open_time: String(d.open_time), close_time: String(d.close_time), break_start: String(d.break_start), break_end: String(d.break_end),
    }
    if (![row.open_time, row.close_time, row.break_start, row.break_end].every(t => HHMM.test(t))) return fail('Times must be like 09:30.', 400)
    if (row.is_open && row.close_time <= row.open_time) return fail(`${k.toUpperCase()}: closing time must be after opening time.`, 400)
    if (row.is_open && row.has_break && !(row.break_start > row.open_time && row.break_end > row.break_start && row.break_end < row.close_time)) {
      return fail(`${k.toUpperCase()}: the break must be inside opening hours.`, 400)
    }
    out[k] = row
  }
  const { data, error } = await c.supabase.from('dentists').update({ working_hours: out }).eq('id', c.dentist.id).select('id')
  if (error || !data?.length) return fail('Could not save your hours. Please try again.', 500)
  return NextResponse.json({ ok: true, hours: out })
}
