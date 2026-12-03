// GET /api/messages/with/[slug] — the chat with this dentist: the existing
// conversation, or an empty one ready for a first message (with the invite
// note if they haven't claimed their profile yet).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { messagesEnabled, senderState, threadWith } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'

export async function GET(_request: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { slug } = await ctx.params
  const db = adminDb()
  const [{ thread, error }, { claimed }] = await Promise.all([threadWith(viewer.id, decodeURIComponent(slug), db), senderState(viewer.id, db)])
  if (!thread) return NextResponse.json({ error: error || 'Dentist not found.' }, { status: 404 })
  return NextResponse.json({ thread, claimed }, { headers: { 'Cache-Control': 'no-store' } })
}
