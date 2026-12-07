// POST /api/corner/report { postId | replyId, reason } — flag a corner post
// or reply for the team. Three reports hide a post until admin checks it.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { postId?: string; replyId?: string; reason?: string } | null
  const ok = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v)
  if (!ok(json?.postId) && !ok(json?.replyId)) return NextResponse.json({ error: 'Not found.' }, { status: 400 })
  const db = adminDb()
  const { error } = await db.from('corner_reports').insert({
    post_id: ok(json?.postId) ? json!.postId : null, reply_id: ok(json?.replyId) ? json!.replyId : null,
    dentist_id: viewer.id, reason: String(json?.reason || '').slice(0, 200) || null,
  })
  if (error) return NextResponse.json({ error: 'Could not report. Please try again.' }, { status: 500 })
  if (ok(json?.postId)) {
    const { count } = await db.from('corner_reports').select('dentist_id', { count: 'exact', head: true }).eq('post_id', json!.postId!)
    if ((count ?? 0) >= 3) await db.from('corner_posts').update({ status: 'hidden' }).eq('id', json!.postId!)
  }
  return NextResponse.json({ ok: true })
}
