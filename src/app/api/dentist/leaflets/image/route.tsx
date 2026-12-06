// GET /api/dentist/leaflets/image?key=extraction — the clinic's leaflet as a
// PNG (1080 wide) with its name, logo and phone, to share on WhatsApp or
// print. Signed-in clinic owner or team member only; private cache.
import { getClinicOwner } from '@/lib/dentistSession'
import { leafletText } from '@/lib/leaflets'
import { leafletImage } from '@/lib/leafletImage'
import { loadLeafletClinic, loadSavedLeaflets } from '@/lib/leafletsServer'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const clinic = await getClinicOwner()
  if (!clinic) return new Response('Please sign in again.', { status: 401 })
  const key = new URL(req.url).searchParams.get('key') || ''
  const [info, { saved }] = await Promise.all([loadLeafletClinic(clinic.id), loadSavedLeaflets(clinic.id)])
  const t = leafletText(key, saved[key])
  if (!t || !info) return new Response('Not found', { status: 404 })
  return leafletImage(t, info)
}
