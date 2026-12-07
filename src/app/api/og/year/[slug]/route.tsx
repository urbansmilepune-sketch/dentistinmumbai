import { brandCard, cardFormat, safePhoto, yearCard } from '@/lib/shareCards'
import { adminDb } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { readPrivacy, shownPhoto } from '@/lib/networkPrivacy'
import { loadYearReview, parseYear, yearStats } from '@/lib/yearReview'

// Year in Review share card: /api/og/year/<slug>?y=2026 (?format=story for
// the tall Instagram version). What Others See > Follower Counts off leaves
// the numbers off the card.

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const format = cardFormat(req)
  try {
    const year = parseYear(new URL(req.url).searchParams.get('y'))
    const { data: rows } = await adminDb().from('dentists').select('*')
      .eq('slug', slug).order('created_at', { ascending: true }).limit(1)
    const d = rows?.[0]
    if (!d || d.is_active === false) return brandCard(format)
    const review = await loadYearReview(d, year)
    return yearCard({
      name: drName(d.name), photo: await safePhoto(shownPhoto(d)), year, firstYear: review.firstYear,
      stats: readPrivacy(d.network_privacy).counts ? yearStats(review) : [],
      slug: d.slug,
    }, format)
  } catch (e) {
    console.error('[og/year] failed', e)
    return brandCard(format)
  }
}
