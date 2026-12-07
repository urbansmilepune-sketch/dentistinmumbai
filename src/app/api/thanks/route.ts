// POST /api/thanks — the signed-in dentist thanks a colleague for a reply.
// Body: { commentId } for a reply on a case, or { replyId } for a reply on a
// post, plus an optional { note } (max 140 characters). One thanks per
// dentist per reply; a second tap just reports it as already sent.
// Thanks can't be taken back (it is a thank-you, not a vote).

import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'
import { cleanNote } from '@/lib/thanks'

const UUID = /^[0-9a-f-]{36}$/i

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { commentId?: string; replyId?: string; note?: string } | null
  const commentId = json?.commentId && UUID.test(json.commentId) ? json.commentId : null
  const replyId = !commentId && json?.replyId && UUID.test(json.replyId) ? json.replyId : null
  if (!commentId && !replyId) return NextResponse.json({ error: 'Reply not found.' }, { status: 400 })
  const note = cleanNote(json?.note)

  const db = adminDb()
  let toId: string | null = null
  let caseId: string | null = null
  let postId: string | null = null
  if (commentId) {
    const { data } = await db.from('case_comments').select('id, dentist_id, case_id').eq('id', commentId).maybeSingle()
    if (!data) return NextResponse.json({ error: 'Reply not found.' }, { status: 404 })
    toId = data.dentist_id; caseId = data.case_id
  } else {
    const { data } = await db.from('network_post_replies').select('id, dentist_id, post_id').eq('id', replyId!).maybeSingle()
    if (!data) return NextResponse.json({ error: 'Reply not found.' }, { status: 404 })
    toId = data.dentist_id; postId = data.post_id
  }
  if (!toId) return NextResponse.json({ error: 'Reply not found.' }, { status: 404 })
  if (toId === viewer.id) return NextResponse.json({ error: "You can't thank yourself." }, { status: 400 })

  // A dentist who blocked the viewer (or was blocked) can't be thanked.
  const { data: blocks } = await db.from('dentist_blocks').select('blocker_id')
    .or(`and(blocker_id.eq.${viewer.id},blocked_id.eq.${toId}),and(blocker_id.eq.${toId},blocked_id.eq.${viewer.id})`).limit(1)
  if (blocks && blocks.length) return NextResponse.json({ error: 'You can’t thank this dentist.' }, { status: 403 })

  const { error } = await db.from('dentist_thanks').insert({
    from_id: viewer.id, to_id: toId,
    case_comment_id: commentId, post_reply_id: replyId,
    case_id: caseId, post_id: postId, note,
  })
  if (error) {
    if (error.code === '23505') return NextResponse.json({ ok: true, already: true })
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Say Thanks is switched on after a quick update. Please try again later.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  }
  after(() => addAlert({ recipientId: toId!, actorId: viewer.id, kind: 'thanks', caseId, postId, commentId: commentId || replyId, snippet: note }))
  return NextResponse.json({ ok: true })
}
