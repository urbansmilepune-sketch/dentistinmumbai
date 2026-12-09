import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { markedPhoto } from '@/lib/photoMark'

// App: a posted photo with the dentistIN mark, for Save / Share
// (9 Dec 2026). /api/app/photo-mark?src=case:<photo id> etc., see src/lib/photoMark.tsx.

export async function GET(request: NextRequest) {
  const src = request.nextUrl.searchParams.get('src') || ''
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  try {
    const r = await markedPhoto(db, me.id, src)
    return r.ok ? r.image : NextResponse.json({ error: r.error }, { status: r.status })
  } catch (e) {
    console.error('[app photo-mark] failed', e)
    return fail('This photo could not be prepared.', 500)
  }
}
