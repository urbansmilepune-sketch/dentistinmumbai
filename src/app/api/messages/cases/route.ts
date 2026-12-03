// GET /api/messages/cases — your own live / in-review cases, for "Share a case" in a chat.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { messagesEnabled, shareableCases } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!messagesEnabled()) return NextResponse.json({ cases: [] })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  return NextResponse.json({ cases: await shareableCases(viewer.id) }, { headers: { 'Cache-Control': 'no-store' } })
}
