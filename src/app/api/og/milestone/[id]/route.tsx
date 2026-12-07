import { brandCard, cardFormat, safePhoto } from '@/lib/shareCards'
import { milestoneCard } from '@/lib/milestoneCard'
import { cityDomainOf, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { loadMilestone } from '@/lib/milestones'

// Milestone status card: /api/og/milestone/<id> (?format=story for the tall
// WhatsApp status / Instagram story version). 6 Dec 2026. Only milestones
// patients may see get a card; others fall back to the brand card.

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const format = cardFormat(req)
  try {
    const x = await loadMilestone(id)
    if (!x || x.m.audience !== 'everyone' || x.m.kind === 'birthday') return brandCard(format)
    const { m, d } = x
    const domain = d.account_type && d.account_type !== 'dentist' ? null : cityDomainOf(d.city)
    return milestoneCard({
      years: m.years, title: m.title, name: drName(d.name), photo: await safePhoto(shownPhoto(d)),
      place: [d.clinic_name, cityNameOf(d.city)].filter(Boolean).join(' · '),
      link: domain ? `${domain}/dentist/${d.slug}` : `dentistinindia.in/professional/${d.slug}`,
      book: !!domain,
    }, format)
  } catch (e) {
    console.error('[og/milestone] failed', e)
    return brandCard(format)
  }
}
