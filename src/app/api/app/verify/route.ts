// GET /api/app/verify  (React Native app, 7 Dec 2026): my verified-badge
// state and the State Dental Councils, as on dentistinindia.in/verify.
// Submitting uses POST /api/india/verify { council, reg }.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { STATE_COUNCILS, loadVerifyInfo } from '@/lib/verification'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const v = await loadVerifyInfo(viewer.id)
  return NextResponse.json({ ...v, councils: STATE_COUNCILS }, { headers: { 'Cache-Control': 'no-store' } })
}
