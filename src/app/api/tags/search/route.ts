// GET /api/tags/search?q=pri — colleagues the signed-in dentist can tag
// (Tag Colleagues, 9 Dec 2026). People they follow come first. An empty q
// lists people they follow. Website and app use the same route.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { searchTaggable } from '@/lib/tags'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const q = String(request.nextUrl.searchParams.get('q') || '').slice(0, 60)
  const people = await searchTaggable(adminDb(), viewer.id, q)
  return NextResponse.json({ people }, { headers: { 'Cache-Control': 'no-store' } })
}
