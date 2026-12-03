// POST /api/network-posts/<id>/like — like or unlike a post (App Home v2,
// 3 Dec 2026). Toggles, like /api/cases/<id>/like. Returns the new state.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'

export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const db = adminDb()
  const { data: post } = await db.from('network_posts').select('id, status, dentist_id').eq('id', id).maybeSingle()
  if (!post || post.status !== 'live') return NextResponse.json({ error: 'Post not found.' }, { status: 404 })
  if (post.dentist_id === viewer.id) return NextResponse.json({ error: 'You can’t like your own post.' }, { status: 400 })

  const { data: existing, error: readErr } = await db.from('network_post_likes').select('post_id')
    .eq('post_id', id).eq('dentist_id', viewer.id).maybeSingle()
  if (readErr) return NextResponse.json({ error: isMissingColumnError(readErr) ? 'Likes on posts open soon.' : 'Could not like. Please try again.' }, { status: 503 })
  if (existing) {
    await db.from('network_post_likes').delete().eq('post_id', id).eq('dentist_id', viewer.id)
  } else {
    const { error } = await db.from('network_post_likes').insert({ post_id: id, dentist_id: viewer.id })
    // 23505: a double tap already liked it.
    if (error && error.code !== '23505') return NextResponse.json({ error: 'Could not like. Please try again.' }, { status: 500 })
  }
  // Recount instead of +1 so two taps at once can't drift the number.
  const { count } = await db.from('network_post_likes').select('post_id', { count: 'exact', head: true }).eq('post_id', id)
  await db.from('network_posts').update({ like_count: count ?? 0 }).eq('id', id)
  return NextResponse.json({ liked: !existing, like_count: count ?? 0 })
}
