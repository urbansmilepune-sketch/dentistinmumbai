// Admin > Messages: one send's recipients, and Pause / Resume / Cancel (9 Dec 2026).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { processQueue } from '@/lib/adminMessages'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const out: unknown[] = []
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await db.from('admin_message_recipients')
      .select('id, dentist_id, channel, to_address, status, error, sent_at, dentists(name, city)')
      .eq('campaign_id', id).order('id').range(from, from + 999)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    out.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return NextResponse.json({ recipients: out })
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const { action } = await request.json().catch(() => ({}))
  if (action === 'pause') {
    await db.from('admin_message_campaigns').update({ status: 'paused' }).eq('id', id).in('status', ['queued', 'sending'])
  } else if (action === 'resume') {
    await db.from('admin_message_campaigns').update({ status: 'queued' }).eq('id', id).eq('status', 'paused')
    await processQueue(db, { campaignId: id, budgetMs: 40000 })
  } else if (action === 'cancel') {
    await db.from('admin_message_campaigns').update({ status: 'cancelled', finished_at: new Date().toISOString() }).eq('id', id).in('status', ['queued', 'sending', 'paused'])
    await db.from('admin_message_recipients').update({ status: 'skipped', error: 'Cancelled by admin' }).eq('campaign_id', id).eq('status', 'queued')
  } else {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
