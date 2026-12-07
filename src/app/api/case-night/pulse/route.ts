// GET /api/case-night/pulse?case=<id>: the reply count of a case, polled by
// the case page while its Case Night is live so readers see "N new replies".
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

const UUID = /^[0-9a-f-]{36}$/i

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const id = request.nextUrl.searchParams.get('case') || ''
  if (!UUID.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 400 })
  const { data } = await adminDb().from('cases').select('comment_count').eq('id', id).maybeSingle()
  return NextResponse.json({ count: data?.comment_count ?? 0 }, { headers: { 'Cache-Control': 'private, no-store' } })
}
