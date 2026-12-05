// GET  /api/contests/entries/[id]/ask  colleagues I can ask in DentistIn + asks left
// POST /api/contests/entries/[id]/ask  { dentistIds } send each an in-app alert
// In-app asks are limited to 5 per entry per month (Ashish, 5 Dec 2026).
// WhatsApp sharing is separate (/share) and has no limit.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { askCandidates, askInApp, contestsEnabled, loadEntry } from '@/lib/contests'

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const entry = await loadEntry(id, viewer.id)
  if (!entry?.mine) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 })
  return NextResponse.json(await askCandidates(id, viewer.id), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const b = (await req.json().catch(() => null)) as { dentistIds?: unknown } | null
  const ids = Array.isArray(b?.dentistIds) ? b!.dentistIds.filter((x): x is string => typeof x === 'string').slice(0, 10) : []
  const res = await askInApp(id, viewer.id, ids)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true, sent: res.sent, asksLeft: res.asksLeft })
}
