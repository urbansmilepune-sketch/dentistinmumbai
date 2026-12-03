// POST /api/network-posts/<id>/vote — answer a poll on a post (App Home v2,
// 3 Dec 2026). Body { option: 0-3 }. One vote per dentist; voting again
// changes the answer. Returns the new counts per choice.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { pollCounts } from '@/lib/postExtras'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { option?: unknown } | null
  const option = Number(json?.option)

  const db = adminDb()
  const { data: post, error: postErr } = await db.from('network_posts').select('id, status, poll_options').eq('id', id).maybeSingle()
  if (postErr) return NextResponse.json({ error: isMissingColumnError(postErr) ? 'Polls open soon.' : 'Could not vote. Please try again.' }, { status: 503 })
  if (!post || post.status !== 'live') return NextResponse.json({ error: 'Post not found.' }, { status: 404 })
  const options = Array.isArray(post.poll_options) ? post.poll_options : []
  if (!Number.isInteger(option) || option < 0 || option >= options.length) return NextResponse.json({ error: 'Pick one of the choices.' }, { status: 400 })

  const { error } = await db.from('network_post_votes').upsert(
    { post_id: id, dentist_id: viewer.id, option_index: option, created_at: new Date().toISOString() },
    { onConflict: 'post_id,dentist_id' },
  )
  if (error) return NextResponse.json({ error: 'Could not vote. Please try again.' }, { status: 500 })
  const counts = (await pollCounts(db, [id])).get(id) || options.map(() => 0)
  return NextResponse.json({ ok: true, myVote: option, counts })
}
