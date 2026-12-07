// POST /api/corner/hide { postId } — the author deletes their own corner post.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { postId?: string } | null
  const postId = String(json?.postId || '')
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return NextResponse.json({ error: 'Not found.' }, { status: 400 })
  const { error } = await adminDb().from('corner_posts').delete().eq('id', postId).eq('dentist_id', viewer.id)
  if (error) return NextResponse.json({ error: 'Could not delete. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
