/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows with optional SQL columns */
// GET /api/app/posts/[id]  (App Home v2, 3 Dec 2026)
// One post for the app's post screen: text, topic, photos, poll with counts,
// likes and every reply. Signed-in dentists only; posts by someone the
// viewer blocked are hidden, as on Home.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { loadBlockedIds } from '@/lib/blocks'
import { drName } from '@/lib/dentistName'
import { topicLabel } from '@/lib/postTopics'
import { pollCounts, viewerPostState } from '@/lib/postExtras'
import { categoryLabel } from '@/lib/products'
import { shownPhoto } from '@/lib/networkPrivacy'
import { viewerThanked } from '@/lib/thanks'
import { loadTags } from '@/lib/tags'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const AUTHOR = 'dentists(id, name, slug, city, profile_photo, network_privacy, is_verified)'

function author(d: any) {
  return { id: d?.id ?? '', name: drName(d?.name), slug: d?.slug ?? '', city: d?.city ?? null, photo: shownPhoto(d), verified: !!d?.is_verified }
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Post not found.', 404)
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)

  const { data: p } = await db.from('network_posts').select(`*, ${AUTHOR}`).eq('id', id).maybeSingle()
  const blocked = await loadBlockedIds(db, me.id)
  if (!p || p.status !== 'live' || blocked.has(p.dentist_id)) return fail('This post was removed.', 404)

  const replySelect = `id, body, created_at, dentist_id, ${AUTHOR}`
  let r: any = await db.from('network_post_replies').select(`${replySelect}, edited_at, products(id, name, brand, status)`).eq('post_id', id).order('created_at').limit(300)
  if (r.error) r = await db.from('network_post_replies').select(`${replySelect}, products(id, name, brand, status)`).eq('post_id', id).order('created_at').limit(300)
  if (r.error) r = await db.from('network_post_replies').select(replySelect).eq('post_id', id).order('created_at').limit(300)
  const poll: string[] | null = Array.isArray(p.poll_options) && p.poll_options.length >= 2 ? p.poll_options : null
  const [counts, state] = await Promise.all([poll ? pollCounts(db, [id]) : Promise.resolve(new Map<string, number[]>()), viewerPostState(db, me.id, [id])])

  // Say Thanks (7 Dec 2026): which replies I already thanked.
  const replyRows = ((r.data || []) as any[]).filter(x => !blocked.has(x.dentist_id))
  const thanked = await viewerThanked(me.id, { postReplyIds: replyRows.filter(x => x.dentist_id !== me.id).map(x => x.id) }, db)
  // Tag Colleagues (9 Dec 2026): tagged on the post, @mentions in replies.
  const [postTags, replyTags] = await Promise.all([
    loadTags(db, 'post', [id], me.id),
    loadTags(db, 'post_reply', replyRows.map(x => x.id as string), me.id),
  ])

  return NextResponse.json({
    id: p.id, kind: p.kind, body: p.body, createdAt: p.created_at,
    topic: p.topic || null, topicLabel: topicLabel(p.topic),
    productCategoryLabel: p.product_category ? categoryLabel(p.product_category) : null,
    photos: Array.isArray(p.photos) ? p.photos : [],
    poll, pollCounts: poll ? (counts.get(id) || [0, 0, 0, 0]).slice(0, poll.length) : null,
    myVote: state.votes.has(id) ? state.votes.get(id) : null,
    likes: p.like_count || 0, liked: state.liked.has(id), mine: p.dentist_id === me.id,
    author: author(p.dentists),
    tags: (postTags.get(id) || []).filter(t => t.status === 'live'),
    myTag: (postTags.get(id) || []).find(t => t.id === me.id) ?? null,
    replies: replyRows.map(x => ({
      mentions: replyTags.get(x.id) || [],
      id: x.id, body: x.body, createdAt: x.created_at, author: author(x.dentists), mine: x.dentist_id === me.id,
      thankedByMe: thanked.has(x.id), edited: !!x.edited_at,
      product: x.products && x.products.status === 'live' ? { name: x.products.name, brand: x.products.brand || null } : null,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
