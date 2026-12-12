// POST /api/corner/report { postId | replyId, reason } — flag a corner post
// or reply for the team (Admin > Anonymous Questions). Three reports hide a
// question or an answer until the team checks it.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { postId?: string; replyId?: string; reason?: string } | null
  const ok = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v)
  if (!ok(json?.postId) && !ok(json?.replyId)) return NextResponse.json({ error: 'Not found.' }, { status: 400 })
  const db = adminDb()
  // One report per person per post or answer.
  const col = ok(json?.postId) ? 'post_id' : 'reply_id'
  const { data: again } = await db.from('corner_reports').select('dentist_id').eq(col, (ok(json?.postId) ? json!.postId : json!.replyId)!).eq('dentist_id', viewer.id).limit(1)
  if (again?.length) return NextResponse.json({ ok: true })
  const { error } = await db.from('corner_reports').insert({
    post_id: ok(json?.postId) ? json!.postId : null, reply_id: ok(json?.replyId) ? json!.replyId : null,
    dentist_id: viewer.id, reason: String(json?.reason || '').slice(0, 200) || null,
  })
  if (error) return NextResponse.json({ error: 'Could not report. Please try again.' }, { status: 500 })
  if (ok(json?.postId)) {
    const { count } = await db.from('corner_reports').select('dentist_id', { count: 'exact', head: true }).eq('post_id', json!.postId!)
    if ((count ?? 0) >= 3) await db.from('corner_posts').update({ status: 'hidden' }).eq('id', json!.postId!).eq('status', 'live')
  } else {
    const { count } = await db.from('corner_reports').select('dentist_id', { count: 'exact', head: true }).eq('reply_id', json!.replyId!)
    // Needs SQL ask-anonymously/1 (corner_replies.status); harmless before it.
    if ((count ?? 0) >= 3) await db.from('corner_replies').update({ status: 'hidden' }).eq('id', json!.replyId!)
  }
  return NextResponse.json({ ok: true })
}
