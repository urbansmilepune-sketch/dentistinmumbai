// Admin > Contests (5 Dec 2026): this month's entries by likes, and the
// Clinical Excellence pick per track, which DentistIn (the company) makes.
//   GET                                          overview
//   POST { contestId, entryId, track, reason }   set the pick for a track
//   POST { contestId, track, action: 'clear' }   remove it
// Same admin_users email gate as the other admin routes.
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminDb } from '@/lib/national'
import { adminContestOverview, clearExcellence, EXCELLENCE_CRITERIA, setExcellence } from '@/lib/contests'

export const dynamic = 'force-dynamic'

async function adminEmail(): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return null
  const { data: row } = await adminDb().from('admin_users').select('id').ilike('email', user.email).maybeSingle()
  return row ? user.email : null
}

export async function GET() {
  if (!(await adminEmail())) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const data = await adminContestOverview()
  return NextResponse.json({ ...data, criteria: EXCELLENCE_CRITERIA }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const by = await adminEmail()
  if (!by) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const contestId = typeof b?.contestId === 'string' ? b.contestId : ''
  const track = typeof b?.track === 'string' && b.track ? b.track : 'national'
  if (!contestId) return NextResponse.json({ error: 'Missing contest' }, { status: 400 })
  if (b?.action === 'clear') { await clearExcellence(contestId, track); return NextResponse.json({ success: true }) }
  const entryId = typeof b?.entryId === 'string' ? b.entryId : ''
  if (!entryId) return NextResponse.json({ error: 'Pick an entry' }, { status: 400 })
  const res = await setExcellence({ contestId, entryId, track, reason: typeof b?.reason === 'string' ? b.reason : null, by })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 })
  return NextResponse.json({ success: true })
}
