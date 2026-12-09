import { NextResponse } from 'next/server'
import { markedPhoto } from '@/lib/photoMark'
import { adminDb, getViewerDentist } from '@/lib/national'

// Website: a posted photo with the dentistIN mark, for Save / Share
// (9 Dec 2026). /api/photo-mark?src=case:<photo id> etc., see src/lib/photoMark.tsx.

export async function GET(req: Request) {
  const src = new URL(req.url).searchParams.get('src') || ''
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  try {
    const r = await markedPhoto(adminDb(), viewer.id, src)
    return r.ok ? r.image : NextResponse.json({ error: r.error }, { status: r.status })
  } catch (e) {
    console.error('[photo-mark] failed', e)
    return NextResponse.json({ error: 'This photo could not be prepared.' }, { status: 500 })
  }
}
