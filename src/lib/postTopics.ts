// Topics for posts on the dentist Home (App Home v2, 3 Dec 2026). Same slugs
// as network_posts.topic (supabase/migrations/20261203200000_home_feed_v2.sql)
// and the app's native-app/src/lib/topics.ts.
export const POST_TOPICS = [
  { slug: 'case', label: 'Case' },
  { slug: 'digital', label: 'Digital Dentistry' },
  // Older posts only: the Lab Work topic became Digital Dentistry (4 Dec 2026).
  { slug: 'lab', label: 'Lab Work' },
  { slug: 'product', label: 'Materials' },
  { slug: 'practice', label: 'Practice' },
  { slug: 'job', label: 'Job' },
  { slug: 'other', label: 'Other' },
] as const

export type PostTopic = (typeof POST_TOPICS)[number]['slug']

export function isPostTopic(v: unknown): v is PostTopic {
  return typeof v === 'string' && POST_TOPICS.some(t => t.slug === v)
}

export function topicLabel(v: string | null | undefined): string | null {
  return POST_TOPICS.find(t => t.slug === v)?.label ?? null
}

/** Only photos we uploaded ourselves (Cloudinary), at most 4. */
export function cleanPostPhotos(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.filter((u): u is string => typeof u === 'string' && /^https:\/\/res\.cloudinary\.com\/[^\s"'<>]+$/.test(u) && u.length < 500).slice(0, 4)
}

/** 2 to 4 short poll choices, or null. */
export function cleanPoll(v: unknown): string[] | null | 'bad' {
  if (v == null) return null
  if (!Array.isArray(v)) return 'bad'
  const opts = v.map(o => String(o ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (opts.length < 2 || opts.length > 4 || opts.some(o => o.length > 60)) return 'bad'
  if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) return 'bad'
  return opts
}
