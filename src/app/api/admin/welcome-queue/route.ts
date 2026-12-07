// GET /api/admin/welcome-queue  Admin › Welcome Queue (6 Dec 2026): every
// new dentist's first case or post in the last 3 days, how long it waited
// for a reply, and how many Welcome Squad members are switched on.
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { loadNewcomerItems, loadWelcomeSquad } from '@/lib/welcome'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const [items, squad] = await Promise.all([loadNewcomerItems(72, db), loadWelcomeSquad(db)])
  return NextResponse.json({ items, squad: squad.length })
}
