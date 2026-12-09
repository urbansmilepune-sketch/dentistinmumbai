// POST /api/tags/<tag id> { action } — the tagged dentist's own controls
// (Tag Colleagues, 9 Dec 2026). Only the dentist who was tagged can do these;
// the person who tagged them is never told.
//   remove  Remove Me From This Case (the "With" line and their profile drop it)
//   hide    Hide From My Profile (still on the case)
//   show    Show On My Profile again
//   approve Review Tags First: let a waiting tag show
//   stop    Stop Dr X Tagging Me (also removes this tag)
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'

const ACTIONS = ['remove', 'hide', 'show', 'approve', 'stop'] as const
type Action = typeof ACTIONS[number]

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { action?: string } | null
  const action = json?.action as Action
  if (!ACTIONS.includes(action) || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })

  const db = adminDb()
  const { data: tag, error } = await db.from('dentist_tags').select('id, tagged_id, tagger_id, status').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Tags open soon.' }, { status: 503 })
  if (!tag || tag.tagged_id !== viewer.id) return NextResponse.json({ error: 'Tag not found.' }, { status: 404 })

  let patch: Record<string, unknown> = {}
  if (action === 'remove' || action === 'stop') patch = { status: 'removed' }
  else if (action === 'hide') patch = { hidden_on_profile: true }
  else if (action === 'show') patch = { hidden_on_profile: false }
  else if (action === 'approve') patch = tag.status === 'pending' ? { status: 'live' } : {}
  if (Object.keys(patch).length) {
    const { error: upErr } = await db.from('dentist_tags').update(patch).eq('id', id)
    if (upErr) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  }
  if (action === 'stop') {
    await db.from('dentist_tag_blocks').upsert({ dentist_id: viewer.id, tagger_id: tag.tagger_id }, { onConflict: 'dentist_id,tagger_id', ignoreDuplicates: true })
  }
  return NextResponse.json({ ok: true })
}
