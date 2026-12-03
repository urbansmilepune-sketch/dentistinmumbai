// GET /api/messages/unread  { enabled, unread }: the red count on the chat
// icon (dentistinindia.in header). 0 and enabled=false until MESSAGES_ENABLED.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { messagesEnabled, unreadCount } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!messagesEnabled()) return NextResponse.json({ enabled: false, unread: 0 }, { headers: { 'Cache-Control': 'no-store' } })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in' }, { status: 401 })
  return NextResponse.json({ enabled: true, unread: await unreadCount(viewer.id) }, { headers: { 'Cache-Control': 'no-store' } })
}
