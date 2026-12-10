// Data for the signed-in dentist home on dentistinindia.in (Nov 2026).
//
// Left column: the dentist's own profile card (same numbers as their public
// expert profile). Middle: the community feed, mixing approved cases and
// Question / Update posts (network_posts). Right: dentists in the same city
// to follow, the clinic snapshot behind "Manage my clinic", and the status
// of their city-site page.
//
// Every query is pinned to the signed-in dentist's id and runs with the
// service key (several tables have RLS that blocks the dentist role).
// Tables added later (network_posts) are optional: a missing table just
// leaves those items out.

import { loadTags, type TagPerson } from '@/lib/tags'
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, AFTER_KINDS, cityNameOf, cityDomainOf, isFoundingDentist, EVENT_KIND_LABEL } from '@/lib/national'
import { loadExpertStats, expertHeadline } from '@/lib/expertProfile'
import { followedIds } from '@/lib/followDigest'
import { casePath } from '@/lib/caseSlug'
import { summaryText } from '@/lib/caseSummary'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { isStudent, isNoClinic, isOffPatientSites, personName, shouldNudgeSwitch, studentLine } from '@/lib/student'
import { drName } from '@/lib/dentistName'
import { topicLabel } from '@/lib/postTopics'
import { profileScore, type ProfileKind } from '@/lib/profileScore'
import { getCityBySlug } from '@/config/cities'
import { consultantCitySlug } from '@/lib/consultant'
import { GBP_ADDED_EVENT } from '@/lib/googleBooking'
import { placeLabel } from '@/lib/eventCountries'
import { firstCaseByAuthor, liveCaseCount, FIRST_CASE_PIN_HOURS, PENDING_FEED_DAYS } from '@/lib/firstCase'
import { loadBlockedIds } from '@/lib/blocks'
import { detailLine, loadRecentRecs } from '@/lib/recommendations'
import { categoryLabel } from '@/lib/products'
import { shownPhoto } from '@/lib/networkPrivacy'
import { viewerThanked } from '@/lib/thanks'
import { loadVideoCaseIds } from './caseVideo'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Author { id: string; name: string; slug: string; city: string | null; photo: string | null }
export interface PostReply {
  id: string; body: string; author: Author; createdAt: string
  /** A product answer on a "which product" question. */
  product: { id: string; name: string; brand: string | null } | null
  /** Say Thanks (6 Dec 2026): the viewer already thanked this reply. */
  thanked?: boolean
  /** Changed by its author after posting (7 Dec 2026). */
  edited?: boolean
  /** @mentioned colleagues (Tag Colleagues, 9 Dec 2026). */
  mentions?: TagPerson[]
}

export type FeedItem =
  | {
      type: 'case'; id: string; href: string; title: string; summary: string
      specialty: string | null; specialtyLabel: string | null; specialtyColor: string; specialtyBg: string
      author: Author; createdAt: string; replies: number; likes: number; photos: string[]; hasFollowup: boolean
      /** Pending admin review: shown to dentists only (27 Nov 2026). */
      inReview: boolean
      /** The author's first case (earliest one that is not rejected). */
      firstCase: boolean
      /** First case from the viewer's city or specialty, under 2 days old: top of the feed. */
      pinned: boolean
      /** Has a YouTube / Instagram video link (9 Dec 2026). */
      hasVideo?: boolean
    }
  | {
      type: 'post'; id: string; kind: 'question' | 'update'; body: string
      author: Author; createdAt: string; replyCount: number
      replies: PostReply[]
      /** "Which product do you use for ...?" (recommendations step 2). */
      productCategory: string | null; productCategoryLabel: string | null
      /** App Home v2 (3 Dec 2026): topic, photos, poll and likes. Empty before its SQL runs. */
      topic: string | null; topicLabel: string | null; photos: string[]; poll: string[] | null; likes: number
      /** The author's first ever post or case (6 Dec 2026): welcome them. */
      firstPost?: boolean
      /** Tagged colleagues (Tag Colleagues, 9 Dec 2026). */
      tags?: TagPerson[]
    }
  | {
      /** A colleague recommends a course, event or consultant (3 Dec 2026). */
      type: 'rec'; id: string; author: Author; createdAt: string
      itemKind: 'course' | 'event' | 'consultant' | 'product'; itemTitle: string; itemSub: string; itemHref: string
      reason: string; detail: string
    }

export interface HomeEvent { title: string; date: string; kindLabel: string; place: string }
export interface Suggestion { slug: string; name: string; photo: string | null; line: string }

export interface DentistHomeData {
  me: {
    id: string; name: string; slug: string; photo: string | null; qualifications: string | null
    cityName: string | null; headline: string; founding: boolean; verified: boolean; skills: string[]
    /** Dental student (3 Dec 2026): no clinic, Switch to Practising card instead. */
    student: boolean
    /** Student whose graduation year has passed: nudge them to switch. */
    graduated: boolean
    /** Registered dentist with no clinic yet: Add Your Clinic card instead. */
    noClinic: boolean
    /** Open to Work (3 Dec 2026). */
    openToWork: { open: boolean; roles: string[]; place: string; visibility: 'clinics' | 'hidden'; hideCurrent: boolean; alerts: boolean }
    /** The dentist's city slug (e.g. 'pune'), for city filters in the app. */
    citySlug: string | null
    cases: number; followers: number; following: number; helpful: number; setup: number
    /** Different colleagues who thanked them or marked a reply helpful (6 Dec 2026). */
    helped: number
    /** Cases live or in review. 0 = show the "post your first case" card. */
    liveCases: number
    /** Profile score by dentist type (src/lib/profileScore.ts, 9 Dec 2026). */
    profile: { kind: ProfileKind; kindLabel: string; pct: number; items: { key: string; label: string; done: boolean }[] }
    /** No Clinic Yet: the city site they show on as a consultant, or null. */
    consultantCity: { name: string; domain: string } | null
  }
  /** My cases admin sent back for new photos (1 Dec 2026). */
  sentBack: { id: string; title: string; href: string; reason: string | null }[]
  followingIds: string[]
  feed: FeedItem[]
  postsEnabled: boolean
  event: HomeEvent | null
  suggestions: Suggestion[]
  clinic: {
    cityName: string | null; domain: string | null
    today: number; requests: number; unpaid: number
    live: boolean; reviews: number; googleButton: boolean; profileViews: number
  }
}

function author(d: any): Author {
  return { id: d?.id ?? '', name: personName(d?.name, d), slug: d?.slug ?? '', city: d?.city ?? null, photo: shownPhoto(d) }
}

function istToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

function monthStartIso(): string {
  const d = new Date()
  d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0)
  return d.toISOString()
}

interface FeedViewer { id: string; city: string | null; specialty: string | null }

async function loadFeed(db: SupabaseClient, viewer: FeedViewer): Promise<{ items: FeedItem[]; postsEnabled: boolean }> {
  const caseSelect = 'id, title, description, specialty, status, comment_count, like_count, created_at, dentist_id, dentists!dentist_id(id, name, slug, city, profile_photo, network_privacy)'
  const [casesRes, pendingRes, postsRes, recs] = await Promise.all([
    db.from('cases').select(caseSelect)
      .eq('status', 'approved').order('created_at', { ascending: false }).limit(40),
    // Cases in review from the last 2 weeks: dentists see them right away.
    db.from('cases').select(caseSelect)
      .eq('status', 'pending').gte('created_at', new Date(Date.now() - PENDING_FEED_DAYS * 86400000).toISOString())
      .order('created_at', { ascending: false }).limit(20),
    loadPosts(db),
    loadRecentRecs(20, db),
  ])
  const postsEnabled = !postsRes.error
  // Blocked dentists' cases, posts and replies are hidden (1 Dec 2026).
  const blocked = await loadBlockedIds(db, viewer.id)
  const cases = [...((casesRes.data || []) as any[]), ...((pendingRes.data || []) as any[])].filter(c => !blocked.has(c.dentist_id))
  const firstByAuthor = await firstCaseByAuthor(cases.map(c => c.dentist_id), db)
  const pinSince = Date.now() - FIRST_CASE_PIN_HOURS * 3600000
  const posts = ((postsRes.error ? [] : postsRes.data || []) as any[]).filter(p => !blocked.has(p.dentist_id))

  const photos = new Map<string, string[]>()
  const followed = new Set<string>()
  const withVideo = await loadVideoCaseIds(db, cases.map(c => c.id as string))
  if (cases.length) {
    const { data } = await db.from('case_photos').select('case_id, url, kind, display_order')
      .in('case_id', cases.map(c => c.id)).order('display_order')
    for (const p of (data || []) as Array<{ case_id: string; url: string; kind: string }>) {
      const list = photos.get(p.case_id) || []
      if (list.length < 3) list.push(p.url)
      photos.set(p.case_id, list)
      if (AFTER_KINDS.includes(p.kind)) followed.add(p.case_id)
    }
  }

  const replies = new Map<string, PostReply[]>()
  const withReplies = posts.filter(p => (p.reply_count || 0) > 0).map(p => p.id)
  if (withReplies.length) {
    const replySelect = 'id, post_id, body, created_at, dentist_id, dentists(id, name, slug, city, profile_photo, network_privacy)'
    const repliesQuery = (select: string) => db.from('network_post_replies').select(select)
      .in('post_id', withReplies).order('created_at', { ascending: true }).limit(500)
    // Product answers need the products SQL; fall back to plain replies before it runs.
    // Newest columns first (edited mark, product answers); each step back works before its SQL has run.
    let { data, error } = await repliesQuery(`${replySelect}, edited_at, product_id, products(id, name, brand, status)`)
    if (error) ({ data, error } = await repliesQuery(`${replySelect}, product_id, products(id, name, brand, status)`))
    if (error) ({ data, error } = await repliesQuery(replySelect))
    if (!error) {
      for (const r of (data || []) as any[]) {
        if (blocked.has(r.dentist_id)) continue
        const list = replies.get(r.post_id) || []
        const prod = r.products && r.products.status === 'live' ? { id: r.products.id as string, name: r.products.name as string, brand: (r.products.brand || null) as string | null } : null
        list.push({ id: r.id, body: r.body, author: author(r.dentists), createdAt: r.created_at, product: prod, edited: !!r.edited_at })
        replies.set(r.post_id, list)
      }
    }
    const others = Array.from(replies.values()).flat().filter(r => r.author.id !== viewer.id).map(r => r.id)
    if (others.length) {
      const done = await viewerThanked(viewer.id, { postReplyIds: others }, db)
      for (const list of replies.values()) for (const r of list) if (done.has(r.id)) r.thanked = true
    }
  }

  // A post that is its author's first ever case or post (personal welcome, 6 Dec 2026).
  const firstPosts = new Set<string>()
  const recentPostAuthors = Array.from(new Set(posts.filter(p => Date.now() - Date.parse(p.created_at) < 7 * 86400000).map(p => p.dentist_id as string)))
  if (recentPostAuthors.length) {
    const [ep, ec] = await Promise.all([
      db.from('network_posts').select('id, dentist_id, created_at').in('dentist_id', recentPostAuthors).order('created_at', { ascending: true }).limit(1000),
      db.from('cases').select('dentist_id, created_at').in('dentist_id', recentPostAuthors).neq('status', 'rejected').order('created_at', { ascending: true }).limit(1000),
    ])
    const firstCaseAt = new Map<string, number>()
    for (const c of (ec.data || []) as any[]) if (!firstCaseAt.has(c.dentist_id)) firstCaseAt.set(c.dentist_id, Date.parse(c.created_at))
    const seen = new Set<string>()
    for (const p of (ep.data || []) as any[]) {
      if (seen.has(p.dentist_id)) continue
      seen.add(p.dentist_id)
      const caseAt = firstCaseAt.get(p.dentist_id)
      if (!ep.error && (caseAt === undefined || caseAt > Date.parse(p.created_at))) firstPosts.add(p.id)
    }
  }

  // Tag Colleagues (9 Dec 2026): tagged people on posts, @mentions in replies.
  const allReplyIds = Array.from(replies.values()).flat().map(r => r.id)
  const [postTags, replyTags] = await Promise.all([
    loadTags(db, 'post', posts.map(p => p.id as string), viewer.id),
    loadTags(db, 'post_reply', allReplyIds, viewer.id),
  ])
  for (const list of replies.values()) for (const r of list) { const m = replyTags.get(r.id); if (m) r.mentions = m }

  const items: FeedItem[] = [
    ...cases.map((c): FeedItem => {
      const spec = getSpecialty(c.specialty)
      const firstCase = firstByAuthor.get(c.dentist_id) === c.id
      const pinned = firstCase && c.dentist_id !== viewer.id && Date.parse(c.created_at) >= pinSince
        && ((!!viewer.city && c.dentists?.city === viewer.city) || (!!viewer.specialty && c.specialty === viewer.specialty))
      return {
        type: 'case', id: c.id, href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }),
        title: c.title, summary: summaryText(c.description, 220),
        specialty: c.specialty ?? null, specialtyLabel: spec?.label ?? null,
        specialtyColor: spec?.color ?? '#475569', specialtyBg: spec?.bg ?? '#F1F5F9',
        author: author(c.dentists), createdAt: c.created_at, replies: c.comment_count || 0, likes: c.like_count || 0,
        photos: photos.get(c.id) || [], hasFollowup: followed.has(c.id),
        inReview: c.status === 'pending', firstCase, pinned, hasVideo: withVideo.has(c.id),
      }
    }),
    ...posts.map((p): FeedItem => ({
      type: 'post', id: p.id, kind: p.kind === 'update' ? 'update' : 'question', body: p.body,
      author: author(p.dentists), createdAt: p.created_at, replyCount: p.reply_count || 0,
      replies: replies.get(p.id) || [],
      productCategory: p.product_category || null,
      productCategoryLabel: p.product_category ? categoryLabel(p.product_category) : null,
      topic: p.topic || null, topicLabel: topicLabel(p.topic),
      photos: Array.isArray(p.photos) ? p.photos : [],
      poll: Array.isArray(p.poll_options) && p.poll_options.length >= 2 ? p.poll_options : null,
      likes: p.like_count || 0,
      firstPost: firstPosts.has(p.id),
      tags: postTags.get(p.id),
    })),
    ...recs.filter(r => !blocked.has(r.by.id)).map((r): FeedItem => ({
      type: 'rec', id: r.id, createdAt: r.createdAt,
      author: { id: r.by.id, name: r.by.name, slug: r.by.slug, city: r.by.city, photo: r.by.photo },
      itemKind: r.item!.kind,
      itemTitle: r.item!.title, itemSub: r.item!.sub, itemHref: r.item!.href,
      reason: r.reason, detail: detailLine({ used_how: r.usedHow, connection: r.connection }),
    })),
  ]
  // Pinned first cases on top, then newest first.
  const pinnedOf = (it: FeedItem) => (it.type === 'case' && it.pinned ? 1 : 0)
  items.sort((a, b) => pinnedOf(b) - pinnedOf(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return { items: items.slice(0, 50), postsEnabled }
}

/** One live post with all its replies, for the website page /posts/<id> (7 Dec 2026). */
export async function loadOnePost(postId: string, viewerId: string, db: SupabaseClient = adminDb()): Promise<Extract<FeedItem, { type: 'post' }> | null> {
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return null
  const base = 'id, kind, body, reply_count, created_at, dentist_id, dentists(id, name, slug, city, profile_photo, network_privacy)'
  let res: any = await db.from('network_posts').select(`${base}, product_category, topic, photos, poll_options, like_count`).eq('id', postId).eq('status', 'live').maybeSingle()
  if (res.error) res = await db.from('network_posts').select(base).eq('id', postId).eq('status', 'live').maybeSingle()
  const p = res.data as any
  if (!p) return null
  const blocked = await loadBlockedIds(db, viewerId)
  if (blocked.has(p.dentist_id)) return null
  const replySelect = 'id, post_id, body, created_at, dentist_id, dentists(id, name, slug, city, profile_photo, network_privacy)'
  const rq = (select: string) => db.from('network_post_replies').select(select).eq('post_id', postId).order('created_at', { ascending: true }).limit(300)
  let { data, error } = await rq(`${replySelect}, edited_at, product_id, products(id, name, brand, status)`)
  if (error) ({ data, error } = await rq(`${replySelect}, product_id, products(id, name, brand, status)`))
  if (error) ({ data, error } = await rq(replySelect))
  const replies: PostReply[] = []
  for (const r of ((error ? [] : data) || []) as any[]) {
    if (blocked.has(r.dentist_id)) continue
    const prod = r.products && r.products.status === 'live' ? { id: r.products.id as string, name: r.products.name as string, brand: (r.products.brand || null) as string | null } : null
    replies.push({ id: r.id, body: r.body, author: author(r.dentists), createdAt: r.created_at, product: prod, edited: !!r.edited_at })
  }
  const others = replies.filter(r => r.author.id !== viewerId).map(r => r.id)
  if (others.length) {
    const done = await viewerThanked(viewerId, { postReplyIds: others }, db)
    for (const r of replies) if (done.has(r.id)) r.thanked = true
  }
  const [postTags, replyTags] = await Promise.all([
    loadTags(db, 'post', [p.id], viewerId),
    loadTags(db, 'post_reply', replies.map(r => r.id), viewerId),
  ])
  for (const r of replies) { const m = replyTags.get(r.id); if (m) r.mentions = m }
  return {
    tags: postTags.get(p.id),
    type: 'post', id: p.id, kind: p.kind === 'update' ? 'update' : 'question', body: p.body,
    author: author(p.dentists), createdAt: p.created_at, replyCount: p.reply_count || 0, replies,
    productCategory: p.product_category || null,
    productCategoryLabel: p.product_category ? categoryLabel(p.product_category) : null,
    topic: p.topic || null, topicLabel: topicLabel(p.topic),
    photos: Array.isArray(p.photos) ? p.photos : [],
    poll: Array.isArray(p.poll_options) && p.poll_options.length >= 2 ? p.poll_options : null,
    likes: p.like_count || 0,
  }
}

// Posts, with the product question tag once the products SQL has run.
async function loadPosts(db: SupabaseClient) {
  const base = 'id, kind, body, reply_count, created_at, dentist_id, dentists(id, name, slug, city, profile_photo, network_privacy)'
  const q = (select: string) => db.from('network_posts').select(select).eq('status', 'live').order('created_at', { ascending: false }).limit(40)
  // Newest columns first; each step back works before that SQL has run.
  const v2 = await q(`${base}, product_category, topic, photos, poll_options, like_count`)
  if (!v2.error) return v2
  const withTag = await q(`${base}, product_category`)
  return withTag.error ? q(base) : withTag
}

async function loadEvent(db: SupabaseClient, city: string | null): Promise<HomeEvent | null> {
  const { data, error } = await db.from('events').select('*').eq('status', 'approved')
    .gte('starts_on', istToday()).order('starts_on').limit(20)
  if (error || !data?.length) return null
  const rows = data as any[]
  const e = rows.find(r => city && r.city === city) || rows[0]
  return { title: e.title, date: e.starts_on, kindLabel: EVENT_KIND_LABEL[e.kind] || 'Event', place: placeLabel(e, cityNameOf) }
}

async function loadSuggestions(db: SupabaseClient, meId: string, city: string | null, following: string[]): Promise<Suggestion[]> {
  if (!city) return []
  const { data, error } = await db.from('dentists')
    .select('id, name, slug, profile_photo, network_privacy, top_skills, specialties, network_claimed_at, created_at')
    .eq('city', city).eq('is_active', true).neq('id', meId)
    .order('created_at', { ascending: true }).limit(300)
  if (error || !data?.length) return []
  const skip = new Set(following)
  const pool = (data as any[]).filter(d => !skip.has(d.id) && d.slug)
  if (!pool.length) return []
  const { data: caseRows } = await db.from('cases').select('dentist_id').eq('status', 'approved').in('dentist_id', pool.map(d => d.id)).limit(1000)
  const caseCount = new Map<string, number>()
  for (const r of (caseRows || []) as Array<{ dentist_id: string }>) caseCount.set(r.dentist_id, (caseCount.get(r.dentist_id) || 0) + 1)
  const score = (d: any) => (caseCount.get(d.id) || 0) * 10 + (d.network_claimed_at ? 5 : 0) + (d.profile_photo ? 1 : 0)
  return pool
    .sort((a, b) => score(b) - score(a))
    .slice(0, 4)
    .map(d => {
      const n = caseCount.get(d.id) || 0
      const what = expertHeadline(d, [])
      return { slug: d.slug, name: drName(d.name), photo: shownPhoto(d), line: n ? `${what} · ${n} case${n === 1 ? '' : 's'}` : what }
    })
}

async function loadClinic(db: SupabaseClient, dentist: any) {
  const today = istToday()
  const count = (r: { count: number | null; error: unknown }) => (r.error ? 0 : r.count ?? 0)
  const [todayRes, reqRes, unpaidRes, reviewRes, gbpRes, viewsRes] = await Promise.all([
    db.from('appointments').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id).eq('appt_date', today).neq('status', 'cancelled'),
    db.from('appointments').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id).eq('status', 'pending').gte('appt_date', today),
    db.from('invoices').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id).in('payment_status', ['pending', 'overdue']),
    db.from('reviews').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id).eq('status', 'approved'),
    db.from('analytics_events').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id).eq('event_type', GBP_ADDED_EVENT),
    db.from('analytics_events').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id).eq('event_type', 'profile_view').gte('created_at', monthStartIso()),
  ])
  return {
    today: count(todayRes), requests: count(reqRes), unpaid: count(unpaidRes),
    reviews: count(reviewRes), googleButton: count(gbpRes) > 0, profileViews: count(viewsRes),
  }
}

export async function loadDentistHome(dentistId: string): Promise<DentistHomeData | null> {
  const db = adminDb()
  const { data: dentist } = await db.from('dentists').select('*').eq('id', dentistId).maybeSingle()
  if (!dentist) return null

  const following = await followedIds(db, dentist.id)
  const stats = await loadExpertStats(dentist)
  const [followingCount, feed, event, suggestions, clinic, liveCases, sentBackRes] = await Promise.all([
    db.from('dentist_follows').select('id', { count: 'exact', head: true }).eq('follower_id', dentist.id),
    loadFeed(db, { id: dentist.id, city: dentist.city ?? null, specialty: stats.topSpecialties[0]?.slug ?? null }),
    loadEvent(db, dentist.city),
    loadSuggestions(db, dentist.id, dentist.city, following),
    loadClinic(db, dentist),
    liveCaseCount(dentist.id, db),
    // Needs the case-photo-privacy SQL; until then the error leaves this empty.
    db.from('cases').select('id, title, rejected_reason').eq('dentist_id', dentist.id).eq('status', 'rejected').not('sent_back_at', 'is', null).limit(5),
  ])

  const cityName = cityNameOf(dentist.city)
  // Students' "First Case or Question" item.
  let hasPost = stats.caseCount > 0
  if (!hasPost && isStudent(dentist)) {
    const { count } = await db.from('network_posts').select('id', { count: 'exact', head: true }).eq('dentist_id', dentist.id)
    hasPost = (count || 0) > 0
  }
  const profile = profileScore(dentist, { hasPost })
  const cSlug = isNoClinic(dentist) ? consultantCitySlug(dentist.student_place) : null
  const consultantCity = cSlug ? { name: getCityBySlug(cSlug).cityName, domain: getCityBySlug(cSlug).domain } : null
  return {
    me: {
      id: dentist.id, name: personName(dentist.name, dentist), slug: dentist.slug, photo: dentist.profile_photo || null,
      qualifications: dentist.qualifications || null, cityName, citySlug: isOffPatientSites(dentist) ? null : dentist.city || null,
      headline: isStudent(dentist) ? studentLine(dentist) : expertHeadline(dentist, stats.topSpecialties),
      student: isStudent(dentist), graduated: shouldNudgeSwitch(dentist), noClinic: isNoClinic(dentist),
      openToWork: { open: !!dentist.open_to_work, roles: Array.isArray(dentist.open_to_work_roles) ? dentist.open_to_work_roles : [], place: dentist.open_to_work_place || '', visibility: dentist.open_to_work_visibility === 'hidden' ? 'hidden' : 'clinics', hideCurrent: dentist.open_to_work_hide_current !== false, alerts: dentist.open_to_work_alerts !== false },
      founding: isFoundingDentist(dentist.created_at), verified: !!dentist.is_verified,
      skills: Array.isArray(dentist.top_skills) ? dentist.top_skills.slice(0, 3) : [],
      cases: stats.caseCount, followers: stats.followerCount, following: followingCount.count ?? 0,
      helpful: stats.helpfulCount, helped: stats.helpedCount, setup: profile.pct, liveCases, profile, consultantCity,
    },
    sentBack: (sentBackRes.error ? [] : sentBackRes.data || []).map((c: any) => ({
      id: c.id, title: c.title, reason: c.rejected_reason || null,
      href: casePath({ id: c.id, title: c.title, city: dentist.city }) + '#replace-photos',
    })),
    followingIds: following,
    feed: feed.items,
    postsEnabled: feed.postsEnabled,
    event,
    suggestions,
    clinic: { cityName, domain: cityDomainOf(dentist.city), live: dentist.is_active !== false, ...clinic },
  }
}

