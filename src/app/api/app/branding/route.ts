// DELETE /api/app/branding?kind=logo|signature  (React Native app, 4 Dec 2026)
// Removes the clinic logo or digital signature, the same RLS-aware update the
// dashboard's Clinic Branding "Remove" does. Uploads use the existing
// /api/dentist/upload-logo, upload-signature and upload-stamp routes, and the
// stamp is removed with DELETE /api/dentist/upload-stamp.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function DELETE(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can change this.', 403)
  const kind = request.nextUrl.searchParams.get('kind')
  const column = kind === 'logo' ? 'clinic_logo_url' : kind === 'signature' ? 'signature_url' : null
  if (!column) return fail('Invalid request.', 400)
  const { data, error } = await c.supabase.from('dentists').update({ [column]: null }).eq('id', c.dentist.id).select('id')
  if (error || !data?.length) return fail('Could not remove it. Please try again.', 500)
  return NextResponse.json({ ok: true })
}
