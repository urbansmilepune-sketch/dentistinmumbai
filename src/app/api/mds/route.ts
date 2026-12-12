// GET /api/mds  today's Daily MDS Question for the signed-in person, their
// answer (with the explanation) if they answered, streak and reminder.
// Website cookie or app Bearer token (12 Dec 2026, src/lib/mdsDaily.ts).
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { getOrCreateInviteCode } from '@/lib/invites'
import { loadDaily } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const [view, code] = await Promise.all([loadDaily(viewer.id), getOrCreateInviteCode(viewer.id).catch(() => null)])
  // Invite Classmates link (the dentist's own invite code, so sign-ups count for them).
  return NextResponse.json({ ...view, inviteUrl: code ? `${NATIONAL_ORIGIN}/invite/${code}` : `${NATIONAL_ORIGIN}/join` }, { headers: { 'Cache-Control': 'no-store' } })
}
