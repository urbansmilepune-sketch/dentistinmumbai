// /api/app/consent/[id]  (React Native app, Dec 2026)
// POST   { status: 'signed' } → the patient signed (on paper or replied "I CONSENT").
// DELETE → remove the record. Through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const b = await request.json().catch(() => null) as { status?: string } | null
  if (b?.status !== 'signed') return fail('Unknown status.', 400)
  const { data, error } = await c.supabase.from('consent_forms').update({ status: 'signed', signed_at: new Date().toISOString(), signature_method: 'manual' })
    .eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not update. Please try again.', 500)
  if (!data?.length) return fail('Consent form not found.', 404)
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { data, error } = await c.supabase.from('consent_forms').delete().eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not delete. Please try again.', 500)
  if (!data?.length) return fail('Consent form not found.', 404)
  return NextResponse.json({ ok: true })
}
