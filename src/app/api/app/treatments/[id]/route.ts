// /api/app/treatments/[id]  (React Native app, Dec 2026)
// POST   { feeFrom, feeTo, minutes } → save fees and time for one treatment.
// DELETE → stop offering it. dentist_treatments rows, through RLS as the
// dentist and scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

function num(v: unknown): number | null | 'bad' {
  if (v === '' || v == null) return null
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? n : 'bad'
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const feeFrom = num(b?.feeFrom), feeTo = num(b?.feeTo), minutes = num(b?.minutes)
  if (feeFrom === 'bad' || feeTo === 'bad' || minutes === 'bad') return fail('Fees and time must be numbers.', 400)
  if (feeFrom != null && feeTo != null && feeTo < feeFrom) return fail('The top fee must be more than the starting fee.', 400)
  const { data, error } = await c.supabase.from('dentist_treatments')
    .update({ fee_from: feeFrom, fee_to: feeTo, duration_mins: minutes }).eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not save. Please try again.', 500)
  if (!data?.length) return fail('Treatment not found.', 404)
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('dentist_treatments').delete().eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not remove it. Please try again.', 500)
  if (!data?.length) return fail('Treatment not found.', 404)
  return NextResponse.json({ ok: true })
}
