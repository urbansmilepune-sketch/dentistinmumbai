// GET  /api/messages/[id]  one chat (marks it read unless it's a request waiting for you)
// POST /api/messages/[id]  { action: 'accept' | 'ignore' | 'mute' | 'unmute' }
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { chatAction, loadThread, messagesEnabled, senderState } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'

export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await ctx.params
  const db = adminDb()
  const [thread, { claimed }] = await Promise.all([loadThread(viewer.id, id, db), senderState(viewer.id, db)])
  if (!thread) return NextResponse.json({ error: 'This chat is no longer available.' }, { status: 404 })
  return NextResponse.json({ thread, claimed }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await ctx.params
  const json = await request.json().catch(() => null) as { action?: unknown } | null
  const res = await chatAction(viewer.id, id, typeof json?.action === 'string' ? json.action : '')
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 })
  return NextResponse.json({ success: true })
}
