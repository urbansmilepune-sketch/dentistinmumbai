// Admin > Messages: who will get it, what is skipped, cost, and a sample (9 Dec 2026).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { costOf, dentistVars, renderFor, nextSendWindow, cityName } from '@/lib/adminMessages'
import { buildFromBody, views30 } from '../shared'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const b = await buildFromBody(db, body)
  if ('error' in b) return NextResponse.json({ error: b.error }, { status: 400 })

  const perChannel: Record<string, { send: number; skip: number }> = {}
  const skipReasons: Record<string, number> = {}
  for (const p of b.plan) {
    perChannel[p.channel] ??= { send: 0, skip: 0 }
    if (p.skip) { perChannel[p.channel].skip++; skipReasons[`${p.channel}: ${p.skip}`] = (skipReasons[`${p.channel}: ${p.skip}`] ?? 0) + 1 }
    else perChannel[p.channel].send++
  }
  const sample = b.people.slice(0, 3)
  const views = b.template.id === 'monthly_stats' ? await views30(db, sample.map(d => d.id)) : {}
  const samples = sample.map(d => ({
    name: d.name, city: cityName(d.city),
    ...renderFor(b.template, dentistVars(d, b.fields, { views30: views[d.id] ?? 0 })),
  }))
  const when = nextSendWindow()
  return NextResponse.json({
    total: b.people.length,
    perChannel,
    skipReasons,
    blocked: b.blocked,
    cost: costOf(b.template, b.plan),
    samples,
    recipients: b.people.slice(0, 1000).map(d => ({ id: d.id, name: d.name, clinic_name: d.clinic_name, city: cityName(d.city) })),
    waitsUntil: when.getTime() > Date.now() + 60000 ? when.toISOString() : null,
  })
}
