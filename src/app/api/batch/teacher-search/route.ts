// GET /api/batch/teacher-search?q= : dentists whose name matches, for
// "Tag a teacher" on /batch (6 Dec 2026).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { searchTeachers } from '@/lib/batch'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const q = String(request.nextUrl.searchParams.get('q') || '').slice(0, 60)
  return NextResponse.json({ people: await searchTeachers(q, viewer.id) })
}
