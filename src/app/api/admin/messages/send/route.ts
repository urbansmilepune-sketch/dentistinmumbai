// Admin > Messages: create a send (or a test to yourself) and start it (9 Dec 2026).
//
// Body: { templateId, fields, audience, channels, confirmCount, scheduleAt?, test?: { phone } }
// Creates one admin_message_campaigns row + one admin_message_recipients row
// per dentist per channel (skipped ones saved as 'skipped' so the log shows
// why), then sends for up to ~40 s here; the cron finishes the rest.
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { createClient as createUserClient } from '@/lib/supabase/server'
import {
  costOf, dentistVars, nextSendWindow, processQueue, audienceLabel, toCleanPhoneForTest,
} from '@/lib/adminMessages'
import { buildFromBody, views30 } from '../shared'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userClient = await createUserClient()
  const { data: { user } } = await userClient.auth.getUser()
  const adminEmail = user?.email || 'admin'

  const body = await request.json().catch(() => ({}))
  const b = await buildFromBody(db, body)
  if ('error' in b) return NextResponse.json({ error: b.error }, { status: 400 })
  const isTest = !!body.test
  const sendable = b.plan.filter(p => !p.skip)

  if (!isTest) {
    if (!b.people.length) return NextResponse.json({ error: 'No dentists match' }, { status: 400 })
    if (b.people.length > 20 && Number(body.confirmCount) !== b.people.length) {
      return NextResponse.json({ error: `Type ${b.people.length} to confirm` }, { status: 400 })
    }
  }

  // Values per dentist (+ profile views for the monthly template).
  const views = b.template.id === 'monthly_stats' ? await views30(db, b.people.map(d => d.id)) : {}

  type Row = { dentist_id: string | null; channel: string; to_address: string; vars: Record<string, string>; status: string; error: string | null }
  let rows: Row[]
  if (isTest) {
    const sample = b.people[0]
    if (!sample) return NextResponse.json({ error: 'No dentists match, so there is nothing to sample' }, { status: 400 })
    const vars = dentistVars(sample, b.fields, { views30: views[sample.id] ?? 0 })
    const phone = toCleanPhoneForTest(String(body.test?.phone || ''))
    rows = []
    for (const ch of b.channels) {
      if (ch === 'email') rows.push({ dentist_id: null, channel: ch, to_address: adminEmail, vars, status: 'queued', error: null })
      else if (phone) rows.push({ dentist_id: null, channel: ch, to_address: phone, vars, status: 'queued', error: null })
    }
    if (!rows.length) return NextResponse.json({ error: 'Add your mobile number to test WhatsApp or SMS' }, { status: 400 })
  } else {
    rows = b.plan.map(p => ({
      dentist_id: p.dentist.id, channel: p.channel, to_address: p.to || '-',
      vars: dentistVars(p.dentist, b.fields, { views30: views[p.dentist.id] ?? 0 }),
      status: p.skip ? 'skipped' : 'queued', error: p.skip,
    }))
  }

  let sendAfter = nextSendWindow()
  if (!isTest && body.scheduleAt) {
    const at = new Date(String(body.scheduleAt))
    if (Number.isNaN(at.getTime())) return NextResponse.json({ error: 'Bad schedule time' }, { status: 400 })
    sendAfter = nextSendWindow(at > new Date() ? at : new Date())
  }
  if (isTest) sendAfter = new Date()

  const { data: camp, error: campErr } = await db.from('admin_message_campaigns').insert({
    created_by: adminEmail,
    template_id: b.template.id,
    template_label: b.template.label,
    fields: b.fields,
    channels: b.channels,
    audience: b.audience,
    audience_label: isTest ? 'Test to me' : audienceLabel(b.audience, b.people.length),
    kind: b.template.kind,
    recipient_count: isTest ? 1 : b.people.length,
    cost_estimate: isTest ? 0 : costOf(b.template, b.plan),
    send_after: sendAfter.toISOString(),
    status: 'queued',
    is_test: isTest,
  }).select('id').single()
  if (campErr || !camp) {
    const missing = /admin_message_campaigns/.test(campErr?.message || '') && /does not exist|schema cache/.test(campErr?.message || '')
    return NextResponse.json({ error: missing ? 'Run admin-messages/1-run-in-supabase.sql in Supabase first' : (campErr?.message || 'Could not save') }, { status: 500 })
  }

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from('admin_message_recipients').insert(rows.slice(i, i + 500).map(r => ({ ...r, campaign_id: camp.id })))
    if (error) {
      await db.from('admin_message_campaigns').update({ status: 'cancelled' }).eq('id', camp.id)
      return NextResponse.json({ error: `Could not queue: ${error.message}` }, { status: 500 })
    }
  }

  let result = { sent: 0, failed: 0 }
  if (sendAfter.getTime() <= Date.now() + 1000) {
    result = await processQueue(db, { campaignId: camp.id, budgetMs: 40000 })
  }
  return NextResponse.json({
    campaignId: camp.id,
    queued: isTest ? rows.length : sendable.length,
    skipped: isTest ? 0 : b.plan.length - sendable.length,
    sentNow: result.sent,
    failedNow: result.failed,
    sendAfter: sendAfter.toISOString(),
  })
}
