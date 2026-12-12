// POST /api/batch/profile { college, year } (6 Dec 2026, features dentists
// will love, round 2): save my dental college and BDS passing-out year, so
// /batch can show my batchmates. Uses the existing dentists.college and
// dentists.graduation_year columns.
import { setCollege } from '@/lib/colleges'
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { cleanCollege, validYear } from '@/lib/batch'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { college?: string; year?: number | string } | null
  const college = cleanCollege(json?.college)
  if (college.length < 4) return NextResponse.json({ error: 'Type your dental college name.' }, { status: 400 })
  const year = json?.year === '' || json?.year == null ? null : validYear(json.year)
  if (json?.year && !year) return NextResponse.json({ error: 'Pick your BDS passing-out year.' }, { status: 400 })
  const { error } = await adminDb().from('dentists').update({ college, graduation_year: year }).eq('id', viewer.id)
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  // Match it to the college list (12 Dec 2026). Best effort: fine before the SQL runs.
  await setCollege(viewer.id, college).catch(() => {})
  return NextResponse.json({ ok: true })
}
