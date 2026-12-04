// GET /api/app/enquiries  (React Native app, Phase 2 front desk, Dec 2026)
// Patient enquiries from the clinic's profile, newest first, the same rows
// the dashboard's Enquiries page shows. Through RLS as the dentist (the
// enquiries table lets only the dentist read them, so team members can't).
import { NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open enquiries.', 403)
  const { data, error } = await c.supabase.from('enquiries')
    .select('id, patient_name, patient_phone, patient_email, treatment, message, source, status, created_at')
    .eq('dentist_id', c.dentist.id).order('created_at', { ascending: false }).limit(200)
  if (error) return fail('Could not load enquiries. Please try again.', 500)
  const enquiries = (data || []).map(e => ({
    id: e.id as string, name: (e.patient_name as string) || 'Patient', phone: (e.patient_phone as string) || null,
    email: (e.patient_email as string) || null, treatment: (e.treatment as string) || null, message: (e.message as string) || null,
    status: (e.status as string) || 'new', at: e.created_at as string,
  }))
  return NextResponse.json({ enquiries, newCount: enquiries.filter(e => e.status === 'new').length }, { headers: { 'Cache-Control': 'no-store' } })
}
