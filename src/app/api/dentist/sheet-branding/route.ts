// GET /api/dentist/sheet-branding (6 Dec 2026): the clinic's name, doctor,
// phone, address and logo (as a data URI) for sheets drawn in the browser,
// such as branded consent forms. See src/lib/brandedSheet.ts.
import { NextResponse } from 'next/server'
import { getClinicOwner } from '@/lib/dentistSession'
import { loadLeafletClinic, logoDataUri } from '@/lib/leafletsServer'

export const dynamic = 'force-dynamic'

export async function GET() {
  const owner = await getClinicOwner()
  if (!owner) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const clinic = await loadLeafletClinic(owner.id)
  const logo = await logoDataUri(clinic?.logo ?? null)
  return NextResponse.json({
    name: clinic?.name || 'Your Clinic', doctor: clinic?.doctor ?? null,
    phone: clinic?.phone ?? null, address: clinic?.address ?? null, logo,
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}
