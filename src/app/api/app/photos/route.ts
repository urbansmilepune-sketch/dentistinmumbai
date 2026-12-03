// GET /api/app/photos  (React Native app, Dec 2026)
// Profile photo, cover photo and clinic gallery by section, like the
// dashboard's Photos page. Uploads go through the existing
// /api/cloudinary/upload route; DELETE /api/app/photos/[id] removes one.
import { NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const [d, g] = await Promise.all([
    c.supabase.from('dentists').select('profile_photo, cover_photo').eq('id', c.dentist.id).maybeSingle(),
    c.supabase.from('gallery_photos').select('id, url, caption, category, created_at').eq('dentist_id', c.dentist.id).order('created_at', { ascending: false }),
  ])
  if (g.error) return fail('Could not load photos. Please try again.', 500)
  return NextResponse.json({
    photo: d.data?.profile_photo || null, cover: d.data?.cover_photo || null, limit: 20,
    gallery: (g.data || []).filter(p => p.category !== 'xray').map(p => ({ id: p.id as string, url: p.url as string, caption: (p.caption as string) || null, category: (p.category as string) || 'interior' })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
