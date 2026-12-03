// POST /api/messages/[id]/report { reason, block? } — report a private chat
// (and optionally block the other dentist). The other dentist isn't told.
// Admin gets an email with the reason and their last 5 messages.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { messagesEnabled, reportChat } from '@/lib/dentistMessages'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await ctx.params
  const json = await request.json().catch(() => null) as { reason?: unknown; block?: unknown } | null
  const reason = typeof json?.reason === 'string' ? json.reason.trim() : ''
  if (!reason) return NextResponse.json({ error: 'Please say what is wrong.' }, { status: 400 })
  const res = await reportChat({ id: viewer.id, name: viewer.name }, id, reason, json?.block === true)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 })
  return NextResponse.json({ success: true })
}
