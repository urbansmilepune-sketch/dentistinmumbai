import { askCard, brandCard, cardFormat, loadAskForShare } from '@/lib/shareCards'

// Share card picture for an Ask DentistIn answer: /api/og/ask/<id>?by=<invite code>.
// ?format=story gives the tall WhatsApp status / Instagram story version.

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const format = cardFormat(req)
  const by = (new URL(req.url).searchParams.get('by') || '').trim().toUpperCase() || null
  try {
    const c = await loadAskForShare(id, by)
    return c ? askCard(c, format) : brandCard(format)
  } catch (e) {
    console.error('[og/ask] failed', e)
    return brandCard(format)
  }
}
