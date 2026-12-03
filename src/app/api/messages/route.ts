// GET  /api/messages  the signed-in dentist's inbox: { enabled, claimed, chats, requests, unread }
// POST /api/messages  send { conversationId? | toSlug?, body, caseId? }
// Dentist-to-dentist private messages (3 Dec 2026, src/lib/dentistMessages.ts).
// Used by dentistinindia.in/messages and by the app (Bearer token).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { loadInbox, messagesEnabled, sendMessage, senderState } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET() {
  if (!messagesEnabled()) return NextResponse.json({ enabled: false, claimed: false, chats: [], requests: [], unread: 0 }, { headers: NO_STORE })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const [{ chats, requests, ok }, { claimed }] = await Promise.all([loadInbox(viewer.id, db), senderState(viewer.id, db)])
  if (!ok) return NextResponse.json({ enabled: false, claimed, chats: [], requests: [], unread: 0 }, { headers: NO_STORE })
  const unread = chats.filter(c => c.unread).length + requests.length
  return NextResponse.json({ enabled: true, claimed, chats, requests, unread }, { headers: NO_STORE })
}

export async function POST(request: NextRequest) {
  if (!messagesEnabled()) return NextResponse.json({ error: 'Messages open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { conversationId?: unknown; toSlug?: unknown; body?: unknown; caseId?: unknown } | null
  if (!json) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const res = await sendMessage(
    { id: viewer.id, name: viewer.name },
    {
      conversationId: typeof json.conversationId === 'string' ? json.conversationId : null,
      toSlug: typeof json.toSlug === 'string' ? json.toSlug.slice(0, 200) : null,
    },
    typeof json.body === 'string' ? json.body : '',
    typeof json.caseId === 'string' && json.caseId ? json.caseId : null,
  )
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, conversationId: res.conversationId, message: res.message, invited: res.invited })
}
