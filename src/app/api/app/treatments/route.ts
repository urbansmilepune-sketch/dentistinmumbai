// /api/app/treatments  (React Native app, Dec 2026)
// GET  → treatments the clinic offers (with fees and time) and the rest of
//        the list to add from. Fees feed the bill after a visit.
// POST { treatmentId } → add one. Same dentist_treatments rows as the
// dashboard's Treatments & fees page, through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const COLS = 'id, treatment_id, fee_from, fee_to, duration_mins, treatments(id, name)'
type Row = { id: string; treatment_id: string; fee_from: number | null; fee_to: number | null; duration_mins: number | null; treatments: { id: string; name: string } | { id: string; name: string }[] | null }
function shape(r: Row) {
  const t = Array.isArray(r.treatments) ? r.treatments[0] : r.treatments
  return { id: r.id, treatmentId: r.treatment_id, name: t?.name || 'Treatment', feeFrom: r.fee_from, feeTo: r.fee_to, minutes: r.duration_mins }
}

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const [all, mine] = await Promise.all([
    c.supabase.from('treatments').select('id, name').order('name'),
    c.supabase.from('dentist_treatments').select(COLS).eq('dentist_id', c.dentist.id),
  ])
  if (all.error || mine.error) return fail('Could not load treatments. Please try again.', 500)
  const offered = ((mine.data || []) as unknown as Row[]).map(shape).sort((a, b) => a.name.localeCompare(b.name))
  const have = new Set(offered.map(o => o.treatmentId))
  return NextResponse.json({
    offered,
    others: (all.data || []).filter(t => !have.has(t.id as string)).map(t => ({ id: t.id as string, name: t.name as string })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as { treatmentId?: string } | null
  if (!b?.treatmentId) return fail('Pick a treatment.', 400)
  const { data, error } = await c.supabase.from('dentist_treatments')
    .insert({ dentist_id: c.dentist.id, treatment_id: b.treatmentId, fee_from: null, fee_to: null }).select(COLS).single()
  if (error || !data) return fail(error?.code === '23505' ? 'You already offer this treatment.' : 'Could not add it. Please try again.', error?.code === '23505' ? 409 : 500)
  return NextResponse.json({ ok: true, treatment: shape(data as unknown as Row) })
}
