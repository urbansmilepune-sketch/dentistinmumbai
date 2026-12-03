/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// POST   /api/recommendations — recommend a course, event, visiting
//        consultant or product (or change your recommendation).
// DELETE /api/recommendations — withdraw it. Body: { itemType, itemId }.
//
// Rules: src/lib/recommendations.ts. Only registration-checked dentists,
// one per item, one real reason, connection disclosed.

import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'
import {
  CONNECTIONS, REASON_MIN, USED_HOW, cleanReason, recommendGate, recommendationsReady,
  type Connection, type ItemType,
} from '@/lib/recommendations'
import { blockReason } from '@/components/national/recommend/blockReason'

const UUID = /^[0-9a-f-]{36}$/i

async function readBody(request: NextRequest): Promise<any | null> {
  try { return await request.json() } catch { return null }
}

function itemOf(body: any): { itemType: ItemType; itemId: string } | null {
  const itemType = body?.itemType === 'event' || body?.itemType === 'consultant' || body?.itemType === 'product' ? body.itemType as ItemType : null
  const itemId = typeof body?.itemId === 'string' && UUID.test(body.itemId) ? body.itemId : null
  return itemType && itemId ? { itemType, itemId } : null
}

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const body = await readBody(request)
  const item = itemOf(body)
  if (!item) return NextResponse.json({ error: 'Something is missing. Please reload and try again.' }, { status: 400 })

  const db = adminDb()
  if (!(await recommendationsReady(db))) return NextResponse.json({ error: 'Recommendations open soon.' }, { status: 503 })
  const blocked = blockReason(await recommendGate(viewer.id, db))
  if (blocked) return NextResponse.json({ error: `${blocked.title}. ${blocked.body}`, verify: true }, { status: 403 })

  const usedHow = String(body.usedHow || '')
  if (!USED_HOW[item.itemType].some(u => u.key === usedHow)) {
    return NextResponse.json({ error: item.itemType === 'consultant' ? 'Say how you have worked with them.' : item.itemType === 'product' ? 'Say how long you have used it.' : 'Say whether you attended it.' }, { status: 400 })
  }
  const reason = cleanReason(body.reason)
  if (reason.length < REASON_MIN) return NextResponse.json({ error: `Write a real reason, at least ${REASON_MIN} characters.` }, { status: 400 })
  const connection = (CONNECTIONS.some(c => c.key === body.connection) ? body.connection : '') as Connection | ''
  if (!connection) return NextResponse.json({ error: 'Say whether you have any connection with them.' }, { status: 400 })

  // The item must exist, and you cannot recommend yourself.
  let notify: string | null = null
  if (item.itemType === 'event') {
    const { data: ev } = await db.from('events').select('id, status, submitted_by').eq('id', item.itemId).maybeSingle()
    if (!ev || (ev as any).status !== 'approved') return NextResponse.json({ error: 'This listing is not live.' }, { status: 404 })
    const submitter = (ev as any).submitted_by as string | null
    if (submitter === viewer.id && connection === 'none') {
      return NextResponse.json({ error: 'You listed this one, so please pick your connection.' }, { status: 400 })
    }
    notify = submitter
  } else if (item.itemType === 'product') {
    // Products have no owner on DentistIn, so nobody is alerted.
    const { data: p } = await db.from('products').select('id, status').eq('id', item.itemId).maybeSingle()
    if (!p || (p as any).status !== 'live') return NextResponse.json({ error: 'This product is not listed.' }, { status: 404 })
  } else {
    if (item.itemId === viewer.id) return NextResponse.json({ error: 'You cannot recommend yourself.' }, { status: 400 })
    const { data: cp } = await db.from('consultant_profiles').select('dentist_id').eq('dentist_id', item.itemId).maybeSingle()
    if (!cp) return NextResponse.json({ error: 'This dentist is not listed as a visiting consultant.' }, { status: 404 })
    notify = item.itemId
  }

  const { data: existing } = await db.from('recommendations').select('id, status')
    .eq('dentist_id', viewer.id).eq('item_type', item.itemType).eq('item_id', item.itemId).maybeSingle()
  const row = { used_how: usedHow, reason, connection, status: 'live', updated_at: new Date().toISOString() }
  const res = existing
    ? await db.from('recommendations').update(row).eq('id', (existing as any).id).select('id').single()
    : await db.from('recommendations').insert({ ...row, dentist_id: viewer.id, item_type: item.itemType, item_id: item.itemId }).select('id').single()
  if (res.error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })

  // Tell the consultant (or the dentist who listed the course) once.
  const isNew = !existing || (existing as any).status !== 'live'
  if (isNew && notify && notify !== viewer.id) {
    after(() => addAlert({ recipientId: notify, actorId: viewer.id, kind: 'recommended', snippet: reason }).then(() => {}))
  }
  return NextResponse.json({ success: true, id: res.data.id })
}

export async function DELETE(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const item = itemOf(await readBody(request))
  if (!item) return NextResponse.json({ error: 'Something is missing.' }, { status: 400 })
  const { error } = await adminDb().from('recommendations')
    .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
    .eq('dentist_id', viewer.id).eq('item_type', item.itemType).eq('item_id', item.itemId)
  if (error) return NextResponse.json({ error: 'Could not withdraw. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
