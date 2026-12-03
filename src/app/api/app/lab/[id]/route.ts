// /api/app/lab/[id]  (React Native app, Dec 2026)
// POST   { status: sent | in_progress | ready | delivered | remake } → move a
//        lab case along; the first time it is ready or delivered, today is
//        stamped as the return date, like the dashboard.
// DELETE → remove the case.
// Through RLS as the dentist, scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

const STATUSES = new Set(['sent', 'in_progress', 'ready', 'delivered', 'remake'])

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as { status?: string } | null
  if (!b?.status || !STATUSES.has(b.status)) return fail('Unknown status.', 400)
  const { data: row } = await c.supabase.from('lab_work').select('id, actual_return_date').eq('id', id).eq('dentist_id', c.dentist.id).maybeSingle()
  if (!row) return fail('Lab case not found.', 404)
  const patch: Record<string, unknown> = { status: b.status }
  if ((b.status === 'ready' || b.status === 'delivered') && !row.actual_return_date) {
    patch.actual_return_date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  }
  const { error } = await c.supabase.from('lab_work').update(patch).eq('id', id).eq('dentist_id', c.dentist.id)
  if (error) return fail('Could not update the lab case. Please try again.', 500)
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('lab_work').delete().eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not delete the lab case. Please try again.', 500)
  if (!data?.length) return fail('Lab case not found.', 404)
  return NextResponse.json({ ok: true })
}
