// GET /api/app/patients?q=  (React Native app, Dec 2026)
// The dentist's own patients, newest first, or matching a name / phone.
// Read through RLS as the dentist (src/lib/appApi.ts appClinicClient).
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'
import { recordedState } from '@/lib/medicineWarnings'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const raw = (request.nextUrl.searchParams.get('q') || '').trim().slice(0, 40)
  let q = c.supabase.from('patients').select('id, name, phone, age, gender, allergies, created_at')
    .eq('dentist_id', c.dentist.id)
  const digits = raw.replace(/\D/g, '')
  if (digits.length >= 4) q = q.ilike('phone', `%${digits.slice(-10)}%`)
  else if (raw.length >= 2) q = q.ilike('name', `%${raw.replace(/[%_,()]/g, ' ').trim().replace(/\s+/g, '%')}%`)
  const { data, error } = await q.order('created_at', { ascending: false }).limit(40)
  if (error) return fail('Could not load patients. Please try again.', 500)
  return NextResponse.json({
    patients: (data || []).map(p => ({
      id: p.id as string, name: (p.name as string) || 'Patient', phone: (p.phone as string) || null,
      age: (p.age as number | null) ?? null, gender: (p.gender as string) || null,
      allergy: recordedState(p.allergies) === 'value',
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
