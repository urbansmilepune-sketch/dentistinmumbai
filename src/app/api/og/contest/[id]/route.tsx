import { brandCard, cardFormat, contestRankCard, safePhoto } from '@/lib/shareCards'
import { contestsEnabled, rankCardFor } from '@/lib/contests'
import { adminDb } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'

// Contest rank card: /api/og/contest/<entryId>?track=endo&format=story.
// "Ranked #3 in Endo, All India" for WhatsApp status and Instagram. Shows
// the dentist's own profile photo and the entry title, never an entry photo.
// Plain brand card while contests are switched off.

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const format = cardFormat(req)
  if (!contestsEnabled()) return brandCard(format)
  try {
    const db = adminDb()
    const card = await rankCardFor(id, new URL(req.url).searchParams.get('track'), db)
    if (!card) return brandCard(format)
    type Row = { name: string | null; profile_photo: string | null; network_privacy: unknown; verified_at: string | null }
    const { data } = await db.from('dentists').select('name, profile_photo, network_privacy, verified_at').eq('id', card.dentistId).maybeSingle()
    const d = data as Row | null
    return contestRankCard({
      ...card,
      name: drName(d?.name, 'Dentist'),
      photo: await safePhoto(d ? shownPhoto(d) : null),
      verified: !!d?.verified_at,
    }, format)
  } catch (e) {
    console.error('[og/contest] failed', e)
    return brandCard(format)
  }
}
