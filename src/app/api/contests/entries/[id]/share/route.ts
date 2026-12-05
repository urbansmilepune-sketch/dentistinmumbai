// POST /api/contests/entries/[id]/share  wa.me link for my own entry.
// Sent from the dentist's own WhatsApp, so it is not limited or counted.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { contestsEnabled, whatsAppShare } from '@/lib/contests'

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const res = await whatsAppShare(id, viewer.id)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, url: res.url, text: res.text })
}
