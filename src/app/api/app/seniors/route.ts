// GET /api/app/seniors  (React Native app, 7 Dec 2026): Our Seniors, as on
// dentistinindia.in/seniors: the senior dentists who answer questions, with
// whether I follow them, and their latest cases.
import { NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { loadSeniors, loadSeniorCases } from '@/lib/seniors'
import { appCaseId } from '@/lib/appLinks'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const [{ enabled, seniors }, cases] = await Promise.all([loadSeniors(db), loadSeniorCases({ limit: 12, days: 120 }, db)])
  const { data: f } = seniors.length
    ? await db.from('dentist_follows').select('following_id').eq('follower_id', viewer.id).in('following_id', seniors.map(s => s.id))
    : { data: [] as Array<{ following_id: string }> }
  const following = new Set(((f || []) as Array<{ following_id: string }>).map(r => r.following_id))
  return NextResponse.json({
    enabled,
    seniors: seniors.map(s => ({ ...s, phone: null, following: following.has(s.id), me: s.id === viewer.id })),
    cases: cases.map(c => ({ ...c, caseId: appCaseId(c.href) })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
