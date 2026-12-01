// POST /api/india/verify — a signed-in dentist on dentistinindia.in asks to
// be verified: State Dental Council + registration number. Our team checks
// it by hand in Admin > Verify (src/app/api/admin/verify). Until then the
// dentist is "pending" and can already use Ask DentistIn and Ask
// colleagues; the badge shows once we verify.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { STATE_COUNCILS, cleanRegNumber } from '@/lib/verification'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })
  if (viewer.is_verified) return NextResponse.json({ ok: true, state: 'verified' })

  const json = await request.json().catch(() => null) as { council?: string; reg?: string } | null
  const council = String(json?.council || '')
  const reg = cleanRegNumber(json?.reg)
  if (!(STATE_COUNCILS as readonly string[]).includes(council)) return NextResponse.json({ error: 'Pick your State Dental Council.' }, { status: 400 })
  if (!/[0-9]/.test(reg) || reg.length < 3) return NextResponse.json({ error: 'Enter your registration number as it is on your certificate.' }, { status: 400 })

  const db = adminDb()
  const { error } = await db.from('dentists').update({
    mci_number: reg, council_state: council, verify_requested_at: new Date().toISOString(), verify_note: null,
  }).eq('id', viewer.id)
  if (error) {
    if (!isMissingColumnError(error)) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
    // Verification SQL not run yet: keep the number at least.
    const { error: e2 } = await db.from('dentists').update({ mci_number: reg }).eq('id', viewer.id)
    if (e2) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, state: 'pending' })
}
