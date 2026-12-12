// GET /api/colleges?q=  college suggestions while a student types (12 Dec 2026).
// Public: only names of dental colleges. Empty until the student-verification SQL runs.
import { NextRequest, NextResponse } from 'next/server'
import { searchColleges } from '@/lib/colleges'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const q = String(request.nextUrl.searchParams.get('q') || '').slice(0, 80)
  const colleges = await searchColleges(q)
  return NextResponse.json({ colleges: colleges.map(c => ({ id: c.id, name: c.name, confirmed: c.status === 'confirmed' })) }, { headers: { 'Cache-Control': 'no-store' } })
}
