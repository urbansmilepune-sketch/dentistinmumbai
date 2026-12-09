// POST /api/network-posts — a "Question" or "Update" post (with a topic,
// photos or a poll since App Home v2, 3 Dec 2026) from the Post wall
// on the dentistinindia.in home. Cases still go through /cases/new (photos
// and patient consent). Posts go live straight away; the team can hide one
// by setting network_posts.status = 'hidden'. Table added by
// supabase/migrations/20261127090000_national_home.sql.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { isCategory } from '@/lib/products'
import { cleanPoll, cleanPostPhotos, isPostTopic } from '@/lib/postTopics'
import { cleanTagIds, saveTags } from '@/lib/tags'

const DAILY_LIMIT = 10

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const json = await request.json().catch(() => null) as { kind?: string; body?: string; productCategory?: string; topic?: string; photos?: unknown; poll?: unknown; tagged_ids?: unknown } | null
  const kind = json?.kind === 'question' || json?.kind === 'update' ? json.kind : null
  const body = String(json?.body || '').replace(/\r\n/g, '\n').trim()
  if (!kind) return NextResponse.json({ error: 'Pick Question or Update.' }, { status: 400 })
  // App Home v2 (3 Dec 2026): a topic, up to 4 photos and an optional poll.
  const topic = isPostTopic(json?.topic) ? json!.topic : null
  const photos = cleanPostPhotos(json?.photos)
  const poll = cleanPoll(json?.poll)
  if (poll === 'bad') return NextResponse.json({ error: 'A poll needs 2 to 4 different choices, each under 60 characters.' }, { status: 400 })
  if (body.length < 10) return NextResponse.json({ error: 'Write a little more (at least 10 characters).' }, { status: 400 })
  if (body.length > 2000) return NextResponse.json({ error: 'Keep it under 2,000 characters.' }, { status: 400 })

  const db = adminDb()
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { count, error: countErr } = await db.from('network_posts').select('id', { count: 'exact', head: true })
    .eq('dentist_id', viewer.id).gte('created_at', since)
  if (countErr) {
    if (isMissingColumnError(countErr)) return NextResponse.json({ error: 'Posting questions and updates opens soon.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not post. Please try again.' }, { status: 500 })
  }
  if ((count ?? 0) >= DAILY_LIMIT) return NextResponse.json({ error: 'You have posted a lot today. Please try again tomorrow.' }, { status: 429 })

  // "Which product do you use for ...?" (recommendations step 2): a question
  // tagged with a product category, answered with products.
  const productCategory = kind === 'question' && isCategory(json?.productCategory) ? json!.productCategory : null
  const row: Record<string, unknown> = { dentist_id: viewer.id, kind, body }
  if (productCategory) row.product_category = productCategory
  if (topic) row.topic = topic
  if (photos.length) row.photos = photos
  if (poll) row.poll_options = poll
  let { data, error } = await db.from('network_posts').insert(row).select('id').single()
  // Before the Home v2 SQL runs: a plain post still goes out, but photos and
  // polls can't be saved, so say so instead of dropping them silently.
  if (error && isMissingColumnError(error)) {
    if (photos.length || poll) return NextResponse.json({ error: 'Photos and polls on posts open soon. Remove them to post now.' }, { status: 503 })
    delete row.topic
    ;({ data, error } = await db.from('network_posts').insert(row).select('id').single())
  }
  // A topic the database does not allow yet (e.g. 'digital' before its SQL
  // runs, 4 Dec 2026): post it without the topic rather than fail.
  if (error && row.topic && (error as { code?: string }).code === '23514') {
    delete row.topic
    ;({ data, error } = await db.from('network_posts').insert(row).select('id').single())
  }
  if (error || !data) return NextResponse.json({ error: 'Could not post. Please try again.' }, { status: 500 })
  // Tag Colleagues (9 Dec 2026).
  const tagIds = cleanTagIds(json?.tagged_ids, viewer.id)
  if (tagIds.length) {
    const postId = data.id as string
    after(() => saveTags({ taggerId: viewer.id, target: 'post', targetId: postId, postId, ids: tagIds, snippet: body }))
  }
  return NextResponse.json({ ok: true, id: data.id })
}
