// GET /api/app/claim  (React Native app, 7 Dec 2026): claim my DentistIn
// India profile, as on dentistinindia.in/claim. Saving uses PATCH
// /api/professional/me { top_skills, patient_line, claim: true }.
import { NextResponse } from 'next/server'
import { SKILL_OPTIONS, adminDb, getViewerDentist } from '@/lib/national'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { data } = await adminDb().from('dentists').select('top_skills, patient_line, network_claimed_at').eq('id', viewer.id).maybeSingle()
  return NextResponse.json({
    claimed: !!data?.network_claimed_at, options: SKILL_OPTIONS,
    skills: ((data?.top_skills as string[] | null) || []).filter(s => SKILL_OPTIONS.includes(s)).slice(0, 3),
    line: (data?.patient_line as string | null) || '',
  }, { headers: { 'Cache-Control': 'no-store' } })
}
