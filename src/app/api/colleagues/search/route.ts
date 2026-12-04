// GET /api/colleagues/search?q=asha — DentistIn dentists by name, for
// "Ask colleagues". Signed-in dentists only. Sorted by name: there is no
// paid ranking anywhere on DentistIn. Never returns phone numbers.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, cityNameOf, getViewerDentist } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const q = (request.nextUrl.searchParams.get('q') || '').replace(/^\s*dr\.?\s+/i, '').replace(/[^a-zA-Z .'-]/g, '').trim().slice(0, 40)
  if (q.length < 2) return NextResponse.json({ results: [] })
  const { data, error } = await adminDb().from('dentists')
    .select('id, name, slug, city, clinic_name, profile_photo, network_privacy, is_verified')
    .eq('is_active', true).neq('id', viewer.id).ilike('name', `%${q.replace(/\s+/g, '%')}%`)
    .order('name').limit(8)
  if (error) return NextResponse.json({ results: [] })
  return NextResponse.json({
    results: ((data || []) as any[]).map(d => ({
      id: d.id, name: drName(d.name), city: cityNameOf(d.city), clinic: d.clinic_name || null, photo: shownPhoto(d), verified: !!d.is_verified,
    })),
  })
}
