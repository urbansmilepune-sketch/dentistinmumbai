// PATCH  /api/dm-messages/<messageId> { body }  edit your own private message (7 Dec 2026)
// DELETE /api/dm-messages/<messageId>           delete it for both people ("This message was deleted")
// Used by dentistinindia.in/messages and by the app (Bearer token).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { deleteMessage, editMessage, messagesEnabled } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await ctx.params
  const json = await request.json().catch(() => null) as { body?: unknown } | null
  const res = await editMessage(viewer.id, id, json?.body)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, message: res.message })
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await ctx.params
  const res = await deleteMessage(viewer.id, id)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status || 400 })
  return NextResponse.json({ success: true })
}
