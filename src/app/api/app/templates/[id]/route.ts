// /api/app/templates/[id]  (React Native app, Dec 2026)
// POST { name, medicines[], advice } → update a prescription template
// (keeps its procedures). DELETE → remove it. Through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

type Med = { name: string; dosage: string; frequency: string; duration: string }
function cleanMeds(v: unknown): Med[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, 20).map(m => {
    const o = (m || {}) as Record<string, unknown>
    const s = (k: string) => String(o[k] ?? '').trim().slice(0, 120)
    return { name: s('name'), dosage: s('dosage'), frequency: s('frequency'), duration: s('duration') }
  }).filter(m => m.name)
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const name = String(b?.name || '').trim().slice(0, 80)
  const meds = cleanMeds(b?.medicines)
  if (!name) return fail('Give the template a name.', 400)
  if (!meds.length) return fail('Add at least one medicine.', 400)
  const { data: row } = await c.supabase.from('emr_templates').select('sections_json').eq('id', id).eq('dentist_id', c.dentist.id).maybeSingle()
  if (!row) return fail('Template not found.', 404)
  const sections = { ...((row.sections_json || {}) as Record<string, unknown>), medications: meds }
  const { error } = await c.supabase.from('emr_templates').update({ name, sections_json: sections, advice: String(b?.advice || '').trim().slice(0, 1000) || null })
    .eq('id', id).eq('dentist_id', c.dentist.id)
  if (error) return fail('Could not save the template. Please try again.', 500)
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('emr_templates').delete().eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not delete. Please try again.', 500)
  if (!data?.length) return fail('Template not found.', 404)
  return NextResponse.json({ ok: true })
}
