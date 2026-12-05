// POST /api/contests/entries/[id]/like  toggle my like (verified dentists only)
// Case entries toggle the normal case like, so it shows on the case too.
import { NextRequest, NextResponse, after } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { contestsEnabled, toggleLike } from '@/lib/contests'
import { addAlert, removeAlert } from '@/lib/networkAlerts'

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in as a dentist to like.' }, { status: 401 })
  const res = await toggleLike(id, viewer.id)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  const caseId = res.caseId
  if (caseId) {
    const alert = { recipientId: res.ownerId, actorId: viewer.id, kind: 'case_like' as const, caseId }
    after(async () => { if (res.liked) await addAlert(alert); else await removeAlert(alert) })
  }
  return NextResponse.json({ success: true, liked: res.liked })
}
