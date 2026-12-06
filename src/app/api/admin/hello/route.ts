// Admin › Personal Hello (6 Dec 2026, features dentists will love, round 2).
// New dentists (joined or claimed in the last 60 days) nobody from the team
// has welcomed personally yet. The message goes from the team member's own
// WhatsApp (a wa.me link), so no template or flag is needed.
// GET: the queue + how many were welcomed. POST {dentistId, channel, sentBy}.
import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'

export const dynamic = 'force-dynamic'

/* eslint-disable @typescript-eslint/no-explicit-any */

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const since = new Date(Date.now() - 60 * 86400000).toISOString()
  const [welcomed, fresh] = await Promise.all([
    db.from('personal_welcomes').select('dentist_id, channel, sent_by, created_at').order('created_at', { ascending: false }).limit(5000),
    db.from('dentists')
      .select('id, name, slug, city, phone, whatsapp, qualifications, account_type, created_at, network_claimed_at, is_active')
      .or(`created_at.gte.${since},network_claimed_at.gte.${since}`)
      .order('created_at', { ascending: false }).limit(300),
  ])
  if (welcomed.error) return NextResponse.json({ enabled: false, queue: [], done: 0, recent: [] })
  const doneIds = new Set(((welcomed.data || []) as any[]).map(r => r.dentist_id as string))
  const rows = ((fresh.data || []) as any[]).filter(d => d.is_active !== false)
  const joinedAt = (d: any) => [d.created_at, d.network_claimed_at].filter(Boolean).sort().pop() as string
  const toItem = (d: any) => ({
    id: d.id, name: d.account_type === 'student' ? String(d.name || '').trim() : drName(d.name), slug: d.slug,
    city: d.account_type === 'student' ? 'Student' : cityNameOf(d.city), qualifications: d.qualifications || null,
    phone: d.whatsapp || d.phone || null, joinedAt: joinedAt(d), claimed: !!d.network_claimed_at,
  })
  const queue = rows.filter(d => !doneIds.has(d.id)).map(toItem).sort((a, b) => Date.parse(b.joinedAt) - Date.parse(a.joinedAt))
  const byId = new Map(rows.map(d => [d.id, d]))
  const recent = ((welcomed.data || []) as any[]).slice(0, 20).map(r => ({
    ...(byId.get(r.dentist_id) ? toItem(byId.get(r.dentist_id)) : { id: r.dentist_id, name: 'Dentist', slug: null, city: null, qualifications: null, phone: null, joinedAt: r.created_at, claimed: false }),
    channel: r.channel, sentBy: r.sent_by, at: r.created_at,
  }))
  const done = ((welcomed.data || []) as any[]).filter(r => r.channel !== 'skipped').length
  return NextResponse.json({ enabled: true, queue, done, recent })
}

export async function POST(req: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const dentistId = String(body.dentistId || '')
  const channel = ['whatsapp', 'call', 'skipped'].includes(body.channel) ? body.channel : 'whatsapp'
  const sentBy = String(body.sentBy || '').trim().slice(0, 40) || null
  if (!dentistId) return NextResponse.json({ error: 'Missing dentist' }, { status: 400 })
  if (body.undo) {
    await db.from('personal_welcomes').delete().eq('dentist_id', dentistId)
    return NextResponse.json({ ok: true })
  }
  const { error } = await db.from('personal_welcomes').upsert({ dentist_id: dentistId, channel, sent_by: sentBy }, { onConflict: 'dentist_id' })
  if (error) return NextResponse.json({ error: 'Could not save. Has the round 2 SQL been run?' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
