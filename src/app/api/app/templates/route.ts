// /api/app/templates  (React Native app, Dec 2026)
// The clinic's own prescription templates (emr_templates): GET lists them,
// POST { name, medicines[], advice } adds one. They show as "(mine)" on the
// visit screen. Same sections_json shape as the dashboard's EMR templates
// page (procedures are kept as they are). Through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

type Med = { name: string; dosage: string; frequency: string; duration: string }
function cleanMeds(v: unknown): Med[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, 20).map(m => {
    const o = (m || {}) as Record<string, unknown>
    const s = (k: string) => String(o[k] ?? '').trim().slice(0, 120)
    return { name: s('name'), dosage: s('dosage'), frequency: s('frequency'), duration: s('duration') }
  }).filter(m => m.name)
}

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('emr_templates').select('id, name, sections_json, advice, used_count')
    .eq('dentist_id', c.dentist.id).order('created_at', { ascending: false })
  if (error) return fail('Could not load templates. Please try again.', 500)
  return NextResponse.json({
    templates: (data || []).map(t => {
      const s = (t.sections_json || {}) as { medications?: Med[] }
      return { id: t.id as string, name: t.name as string, medicines: Array.isArray(s.medications) ? s.medications : [], advice: (t.advice as string) || '', used: Number(t.used_count || 0) }
    }),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const name = String(b?.name || '').trim().slice(0, 80)
  const meds = cleanMeds(b?.medicines)
  if (!name) return fail('Give the template a name.', 400)
  if (!meds.length) return fail('Add at least one medicine.', 400)
  const { data, error } = await c.supabase.from('emr_templates').insert({
    dentist_id: c.dentist.id, name, sections_json: { procedures: [], medications: meds },
    advice: String(b?.advice || '').trim().slice(0, 1000) || null, used_count: 0,
  }).select('id').single()
  if (error || !data) return fail('Could not save the template. Please try again.', 500)
  return NextResponse.json({ ok: true, id: data.id })
}
