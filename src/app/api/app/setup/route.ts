/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// /api/app/setup  (React Native app, 4 Dec 2026)
// "Finish Your Profile" in the app: the same 5 steps and score as the
// website wizard (/for-dentists/onboard, src/lib/setupSteps.ts), plus the
// clinic's area. Through RLS as the dentist, like the other /api/app routes.
//
// GET  → steps, score, and what each step needs.
// POST { step, ... } → save one step:
//   registration { mciNumber }
//   location     { mapsEmbed, areaId? | subArea? }   (mapsEmbed from POST /api/dentist/maps-embed)
//   fee          { fee, treatmentIds[] }
//   about        { bio, useDefaultHours? }
// The photo step uses the existing photo upload (/api/cloudinary/upload).
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'
import { CITY_CONFIGS, getCityBySlug } from '@/config/cities'
import { DEFAULT_SETUP_HOURS, SETUP_TREATMENTS, draftBio, setupPct, setupSteps } from '@/lib/setupSteps'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COLS = 'id, name, clinic_name, city, sub_area, area_id, account_type, profile_photo, mci_number, maps_embed, consultation_fee, bio, working_hours, qualifications, degree, experience_years, areas(name)'

async function load(c: NonNullable<Awaited<ReturnType<typeof appClinicClient>>>) {
  const { data, error } = await c.supabase.from('dentists').select(COLS).eq('id', c.dentist.id).maybeSingle()
  return error ? null : (data as any)
}

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const d = await load(c)
  if (!d) return fail('Could not load your profile. Please try again.', 500)

  const known = !!d.city && Object.prototype.hasOwnProperty.call(CITY_CONFIGS, d.city)
  const cityName = known ? getCityBySlug(d.city).cityName : (d.sub_area || d.city || '')
  const [areasRes, treatRes] = await Promise.all([
    known ? c.supabase.from('areas').select('id, name').eq('city', d.city).order('name', { ascending: true }).limit(300) : Promise.resolve({ data: [] }),
    c.supabase.from('dentist_treatments').select('treatment_id').eq('dentist_id', d.id),
  ])
  const have = new Set(((treatRes as any).data || []).map((r: any) => r.treatment_id as string))
  const areaName = (Array.isArray(d.areas) ? d.areas[0]?.name : d.areas?.name) || (known ? d.sub_area : '') || ''
  const treatments = SETUP_TREATMENTS.map(t => ({ ...t, on: have.has(t.id) }))
  const hoursSaved = !!d.working_hours && Object.values(d.working_hours as Record<string, any>).some(v => v?.is_open)

  return NextResponse.json({
    skip: d.account_type === 'student' || d.account_type === 'no_clinic',
    pct: setupPct(d),
    steps: setupSteps(d).map(s => ({ step: s.step, key: s.key, label: s.label, minutes: s.minutes, live: s.neededToGoLive, done: s.done })),
    name: d.name || '', clinicName: d.clinic_name || '', city: d.city || null, cityName,
    photo: d.profile_photo || null,
    mciNumber: d.mci_number || '',
    location: {
      saved: !!d.maps_embed,
      query: [d.clinic_name, areaName, cityName].filter(Boolean).join(', '),
      areas: ((areasRes as any).data || []).map((a: any) => ({ id: a.id as string, name: a.name as string })),
      areaId: d.area_id || null, areaName,
    },
    fee: d.consultation_fee ? String(d.consultation_fee) : '',
    treatments,
    bio: d.bio || '',
    bioDraft: draftBio({
      name: d.name, qualifications: d.degree || d.qualifications, experience_years: d.experience_years,
      clinic_name: d.clinic_name, area: areaName, city: cityName, mci_number: d.mci_number,
      treatments: treatments.filter(t => t.on).map(t => t.name.toLowerCase()),
    }),
    hoursSaved,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can change this.', 403)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!b || typeof b.step !== 'string') return fail('Invalid request.', 400)
  const str = (k: string, max: number) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '')
  const upd = (patch: Record<string, unknown>) => c.supabase.from('dentists').update(patch).eq('id', c.dentist.id).select('id')

  if (b.step === 'registration') {
    const reg = str('mciNumber', 60)
    if (!reg) return fail('Please enter your registration number.', 400)
    const { data, error } = await upd({ mci_number: reg })
    if (error || !data?.length) return fail('Could not save. Please try again.', 500)
  } else if (b.step === 'location') {
    const embed = str('mapsEmbed', 4000)
    if (!/^<iframe\s[^>]*src="https:\/\/(www\.)?google\.com\/maps\/embed|^<iframe\s[^>]*src="https:\/\/maps\.google\.com\//i.test(embed)) return fail('Pick your clinic on Google Maps first.', 400)
    const patch: Record<string, unknown> = { maps_embed: embed }
    const areaId = str('areaId', 40)
    if (areaId) {
      if (!UUID.test(areaId)) return fail('Pick an area from the list.', 400)
      const { data: me } = await c.supabase.from('dentists').select('city').eq('id', c.dentist.id).maybeSingle()
      const { data: area } = await c.supabase.from('areas').select('id, name, city').eq('id', areaId).maybeSingle()
      if (!area || (area as any).city !== (me as any)?.city) return fail('Pick an area from the list.', 400)
      patch.area_id = areaId
      patch.sub_area = (area as any).name
    } else if (str('subArea', 80)) {
      patch.sub_area = str('subArea', 80)
    }
    const { data, error } = await upd(patch)
    if (error || !data?.length) return fail('Could not save your location. Please try again.', 500)
  } else if (b.step === 'fee') {
    const fee = Number(b.fee)
    if (!Number.isFinite(fee) || fee < 0 || fee > 100000) return fail('Enter your consultation fee.', 400)
    const { data, error } = await upd({ consultation_fee: Math.round(fee) })
    if (error || !data?.length) return fail('Could not save your fee. Please try again.', 500)
    const allowed = new Set(SETUP_TREATMENTS.map(t => t.id))
    const want = (Array.isArray(b.treatmentIds) ? b.treatmentIds : []).filter((x): x is string => typeof x === 'string' && allowed.has(x))
    if (want.length) {
      const { data: rows } = await c.supabase.from('dentist_treatments').select('treatment_id').eq('dentist_id', c.dentist.id)
      const have = new Set((rows || []).map((r: any) => r.treatment_id as string))
      const add = want.filter(id => !have.has(id)).map(treatment_id => ({ dentist_id: c.dentist.id, treatment_id, fee_from: null, fee_to: null }))
      if (add.length) {
        const { error: tErr } = await c.supabase.from('dentist_treatments').insert(add)
        if (tErr) return fail('Your fee is saved, but treatments could not be added. Add them in Fees.', 500)
      }
    }
  } else if (b.step === 'about') {
    const bio = str('bio', 3000)
    const patch: Record<string, unknown> = { bio }
    if (b.useDefaultHours === true) patch.working_hours = DEFAULT_SETUP_HOURS
    const { data, error } = await upd(patch)
    if (error || !data?.length) return fail('Could not save. Please try again.', 500)
  } else {
    return fail('Invalid request.', 400)
  }
  const d = await load(c)
  return NextResponse.json({ ok: true, pct: d ? setupPct(d) : null })
}
