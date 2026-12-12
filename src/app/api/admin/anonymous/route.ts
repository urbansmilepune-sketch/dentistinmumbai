// GET  /api/admin/anonymous   questions waiting for the check, reported questions and answers
// POST /api/admin/anonymous { postId, action: approve | send_back | remove | restore, note? }
//      /api/admin/anonymous { replyId, action: remove | restore }
// Admin › Anonymous Questions (Ask Anonymously, 12 Dec 2026). Admins see who
// asked; nobody else ever does.
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { adminQueue, isUuid } from '@/lib/corner'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const data = await adminQueue(db)
  return NextResponse.json({ sql_run: data.ready, ...data })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await request.json().catch(() => null) as { postId?: unknown; replyId?: unknown; action?: unknown; note?: unknown } | null
  const now = new Date().toISOString()
  if (isUuid(b?.postId)) {
    const id = b.postId as string
    let patch: Record<string, unknown>
    if (b?.action === 'approve' || b?.action === 'restore') patch = { status: 'live', reviewed_at: now, review_note: null }
    else if (b?.action === 'send_back') {
      const note = String(b?.note || '').trim().slice(0, 300)
      if (note.length < 5) return NextResponse.json({ error: 'Tell them what to change.' }, { status: 400 })
      patch = { status: 'sent_back', reviewed_at: now, review_note: note }
    } else if (b?.action === 'remove') patch = { status: 'hidden', reviewed_at: now }
    else return NextResponse.json({ error: 'Pick what to do.' }, { status: 400 })
    const { error } = await db.from('corner_posts').update(patch).eq('id', id)
    if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 })
    if (b?.action !== 'approve') await db.from('corner_reports').update({ resolved_at: now }).eq('post_id', id).is('resolved_at', null)
    return NextResponse.json({ success: true })
  }
  if (isUuid(b?.replyId) && (b?.action === 'remove' || b?.action === 'restore')) {
    const id = b.replyId as string
    const { data: r, error } = await db.from('corner_replies').update({ status: b.action === 'remove' ? 'hidden' : 'live' }).eq('id', id).select('post_id').maybeSingle()
    if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 })
    await db.from('corner_reports').update({ resolved_at: now }).eq('reply_id', id).is('resolved_at', null)
    if (r?.post_id) {
      const { count } = await db.from('corner_replies').select('id', { count: 'exact', head: true }).eq('post_id', r.post_id).eq('status', 'live')
      await db.from('corner_posts').update({ reply_count: count ?? 0 }).eq('id', r.post_id)
    }
    return NextResponse.json({ success: true })
  }
  return NextResponse.json({ error: 'Pick what to do.' }, { status: 400 })
}
