// /api/app/patients/[id]/images  (React Native app, Phase 2 front desk, Dec 2026)
// The patient's X-rays and photos, the same patient_images rows as the
// dashboard's X-Rays & Photos vault.
// GET                                   → the images, newest first.
// POST { url, publicId, type, teeth?, notes?, date? } → save one the app
//        uploaded through /api/cloudinary/upload (type 'patient_photo').
// DELETE ?imageId=                      → delete one.
// Through RLS as the dentist, scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Must match the image_type CHECK constraint (src/components/dental/ImageVault.tsx).
const TYPES = [
  { id: 'opg', label: 'OPG', kind: 'xray' }, { id: 'iopa', label: 'IOPA', kind: 'xray' },
  { id: 'periapical', label: 'Periapical', kind: 'xray' }, { id: 'bitewing', label: 'Bitewing', kind: 'xray' },
  { id: 'cbct', label: 'CBCT', kind: 'xray' }, { id: 'photo_before', label: 'Before', kind: 'photo' },
  { id: 'photo_after', label: 'After', kind: 'photo' }, { id: 'other', label: 'Other', kind: 'other' },
]

async function owned(id: string) {
  if (!UUID.test(id)) return { error: fail('Patient not found.', 404) }
  const c = await appClinicClient()
  if (!c) return { error: fail('Please sign in again.', 401) }
  const { data } = await c.supabase.from('patients').select('id').eq('id', id).eq('dentist_id', c.dentist.id).maybeSingle()
  if (!data) return { error: fail('Patient not found.', 404) }
  return { c }
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const o = await owned(id)
  if (!o.c) return o.error
  const { data, error } = await o.c.supabase.from('patient_images').select('id, image_url, image_type, tooth_numbers, notes, taken_date, created_at')
    .eq('patient_id', id).eq('dentist_id', o.c.dentist.id).order('created_at', { ascending: false }).limit(200)
  if (error) return fail('Could not load X-rays and photos. Only the clinic owner can open them for now.', 403)
  return NextResponse.json({
    types: TYPES,
    images: (data || []).map(x => ({
      id: x.id as string, url: x.image_url as string, type: x.image_type as string,
      teeth: (x.tooth_numbers as string) || null, notes: (x.notes as string) || null,
      date: String(x.taken_date || x.created_at).slice(0, 10),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const o = await owned(id)
  if (!o.c) return o.error
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const url = String(b?.url || '')
  if (!/^https:\/\/res\.cloudinary\.com\//.test(url)) return fail('The upload did not finish. Please try again.', 400)
  const type = String(b?.type || '')
  if (!TYPES.some(t => t.id === type)) return fail('Pick what kind of picture this is.', 400)
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b?.date || '')) ? String(b!.date) : null
  const { data, error } = await o.c.supabase.from('patient_images').insert({
    patient_id: id, dentist_id: o.c.dentist.id, image_url: url, image_type: type,
    tooth_numbers: String(b?.teeth || '').trim().slice(0, 60) || null,
    notes: String(b?.notes || '').trim().slice(0, 500) || null,
    taken_date: date, cloudinary_public_id: String(b?.publicId || '').slice(0, 300) || null,
  }).select('id').single()
  if (error || !data) return fail('Could not save the picture. Only the clinic owner can add them for now.', 403)
  return NextResponse.json({ ok: true, id: data.id })
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const o = await owned(id)
  if (!o.c) return o.error
  const imageId = request.nextUrl.searchParams.get('imageId') || ''
  if (!UUID.test(imageId)) return fail('Picture not found.', 404)
  const { data, error } = await o.c.supabase.from('patient_images').delete()
    .eq('id', imageId).eq('patient_id', id).eq('dentist_id', o.c.dentist.id).select('id')
  if (error || !data?.length) return fail('Could not delete the picture.', 403)
  return NextResponse.json({ ok: true })
}
