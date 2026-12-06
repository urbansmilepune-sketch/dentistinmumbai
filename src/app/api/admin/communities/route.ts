// GET  /api/admin/communities                         all communities + reports open over 48 hours
// POST /api/admin/communities { communityId, action }  action: hide | unhide (whole community)
//      /api/admin/communities { kind, targetId, decision }  remove or keep a reported post/reply
// Admin › Communities (6 Dec 2026).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { adminOverview, isUuid } from '@/lib/communities'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const data = await adminOverview(db)
  return NextResponse.json({ sql_run: data.ready, communities: data.communities, overdue: data.overdue })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) as { communityId?: unknown; action?: unknown; kind?: unknown; targetId?: unknown; decision?: unknown } | null
  const now = new Date().toISOString()
  if (isUuid(b?.communityId) && (b?.action === 'hide' || b?.action === 'unhide')) {
    const { error } = await db.from('communities').update({ status: b.action === 'hide' ? 'hidden' : 'live', updated_at: now }).eq('id', b.communityId as string)
    if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 })
    return NextResponse.json({ success: true })
  }
  if ((b?.kind === 'post' || b?.kind === 'reply') && isUuid(b?.targetId) && (b?.decision === 'remove' || b?.decision === 'keep')) {
    const table = b.kind === 'reply' ? 'community_replies' : 'community_posts'
    const col = b.kind === 'reply' ? 'reply_id' : 'post_id'
    await db.from(table).update(b.decision === 'remove' ? { status: 'removed' } : { status: 'live', report_count: 0 }).eq('id', b.targetId as string)
    await db.from('community_reports').update({ resolved_at: now, resolution: b.decision === 'remove' ? 'removed' : 'kept' }).eq(col, b.targetId as string).is('resolved_at', null)
    return NextResponse.json({ success: true })
  }
  return NextResponse.json({ error: 'Pick what to do.' }, { status: 400 })
}
