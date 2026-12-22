// POST /api/network-posts/<id>/report { reason, replyId? } (22 Dec 2026)
// Report a text post ("Share an update" / question) or one of its replies.
// Apple asks that every kind of user content can be reported in the app.
// No new table: the admin gets an email with the reason and the text, the
// same way reported private chats are handled.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const clip = (s: unknown, n: number) => {
  const t = typeof s === 'string' ? s.trim() : ''
  return t.length > n ? `${t.slice(0, n)}…` : t
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!UUID.test(id)) return NextResponse.json({ error: 'Post not found.' }, { status: 404 })
  const json = await request.json().catch(() => null) as { reason?: unknown; replyId?: unknown } | null
  const reason = clip(json?.reason, 500)
  if (!reason) return NextResponse.json({ error: 'Please say what is wrong.' }, { status: 400 })
  const replyId = typeof json?.replyId === 'string' && UUID.test(json.replyId) ? json.replyId : null

  const db = adminDb()
  const { data: post } = await db.from('network_posts')
    .select('id, body, dentists(name, slug)').eq('id', id).maybeSingle()
  if (!post) return NextResponse.json({ error: 'Post not found.' }, { status: 404 })

  let reply: any = null
  if (replyId) {
    const { data } = await db.from('network_post_replies')
      .select('id, body, dentists(name, slug)').eq('id', replyId).eq('post_id', id).maybeSingle()
    if (!data) return NextResponse.json({ error: 'Reply not found.' }, { status: 404 })
    reply = data
  }

  const target: any = reply || post
  const who = Array.isArray(target.dentists) ? target.dentists[0] : target.dentists
  const { sendAdminMessagesAlert } = await import('@/lib/email')
  const sent = await sendAdminMessagesAlert({
    heading: reply ? 'A reply on a post was reported' : 'A post was reported',
    intro: `${viewer.name || 'A dentist'} reported ${reply ? 'a reply' : 'a post'} by ${who?.name || 'a dentist'}.`,
    rows: [
      ['Reason', reason],
      ['Written by', `${who?.name || 'Dentist'} (/professional/${who?.slug || ''})`],
      [reply ? 'Reply' : 'Post', clip(target.body, 600)],
      ...(reply ? [['On post', clip(post.body, 300)] as [string, string]] : []),
      ['Post id', id],
      ...(reply ? [['Reply id', reply.id] as [string, string]] : []),
    ],
  })
  if (!sent) return NextResponse.json({ error: 'Could not send the report. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
