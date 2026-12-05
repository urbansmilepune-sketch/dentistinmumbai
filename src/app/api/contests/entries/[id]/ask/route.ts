// POST /api/contests/entries/[id]/ask  count one "ask for likes" (max 5 per
// entry per month) and get the wa.me link. The message goes from the
// dentist's own WhatsApp: no template, no MSG91 cost.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { askForLikes, contestsEnabled } from '@/lib/contests'

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const res = await askForLikes(id, viewer.id)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, url: res.url, text: res.text, asksLeft: res.asksLeft })
}
