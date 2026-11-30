// GET /api/dentist/stamp-image — streams the signed-in clinic's stamp PNG.
//
// Used by the client-side jsPDF documents (invoice, treatment plan, consent)
// and the Clinic Branding preview. Only the clinic owner or active staff of
// that clinic get it (resolveCurrentDentist); there is no way to ask for
// another clinic's stamp. Never cached by shared caches.
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveCurrentDentist } from '@/lib/currentDentist'
import { fetchStampBytes } from '@/lib/clinicStampServer'

export async function GET() {
  const supabase = await createClient()
  const dentist = await resolveCurrentDentist<{ id: string; stamp_updated_at: string | null }>(supabase, 'id, stamp_updated_at')
  if (!dentist) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!dentist.stamp_updated_at) return NextResponse.json({ error: 'No stamp' }, { status: 404 })

  const bytes = await fetchStampBytes(dentist.id)
  if (!bytes) return NextResponse.json({ error: 'Stamp unavailable' }, { status: 404 })

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, no-store',
    },
  })
}
