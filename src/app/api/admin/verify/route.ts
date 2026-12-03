// Admin "Verify" queue (1 Dec 2026, verified dentist badge).
//   GET  — dentists waiting for a council check: not verified, with a
//          registration number, newest request first. Plus counts.
//   POST — { id, action: 'verify' | 'reject' | 'unverify', note? }
//          verify   → is_verified = true, verified_at = now
//          reject   → keeps them unverified, saves the reason (the dentist
//                     sees it on /verify and can fix the number)
//          unverify → takes the badge away again
// We check numbers by hand on the State Dental Council register.
//
// 3 Dec 2026: "checked" now means verified_at is set. is_verified alone also
// means "approved to be listed" on city sites, so the queue includes listed
// dentists whose number was never checked, and "Can't verify" / "unverify"
// no longer take anyone off the city site (that stays in Admin > Dentists).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { isMissingColumnError } from '@/lib/national'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const full = 'id, name, slug, email, phone, city, clinic_name, qualifications, mci_number, council_state, verify_requested_at, verify_note, created_at, is_active'
  let sqlRun = true
  let { data, error } = await db.from('dentists').select(`${full}, is_verified`).is('verified_at', null).eq('is_active', true)
    .not('mci_number', 'is', null).neq('mci_number', '').order('verify_requested_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false }).limit(300)
  if (error && isMissingColumnError(error)) {
    sqlRun = false
    ;({ data, error } = await db.from('dentists').select('id, name, slug, email, phone, city, clinic_name, qualifications, mci_number, created_at, is_active')
      .eq('is_verified', false).eq('is_active', true).not('mci_number', 'is', null).neq('mci_number', '')
      .order('created_at', { ascending: false }).limit(300) as any)
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const { count: verified } = sqlRun
    ? await db.from('dentists').select('id', { count: 'exact', head: true }).not('verified_at', 'is', null)
    : await db.from('dentists').select('id', { count: 'exact', head: true }).eq('is_verified', true)
  const { count: noNumber } = await db.from('dentists').select('id', { count: 'exact', head: true }).eq('is_verified', false).eq('is_active', true).or('mci_number.is.null,mci_number.eq.')
  return NextResponse.json({ waiting: data || [], verified: verified ?? 0, no_number: noNumber ?? 0, sql_run: sqlRun })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const json = await request.json().catch(() => null) as { id?: string; action?: string; note?: string } | null
  const id = String(json?.id || '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 })
  const now = new Date().toISOString()
  let patch: Record<string, unknown>
  let fallback: Record<string, unknown> | null
  if (json?.action === 'verify') {
    patch = { is_verified: true, verified_at: now, verify_note: null }
    fallback = { is_verified: true }
  } else if (json?.action === 'unverify') {
    patch = { verified_at: null }
    fallback = null
  } else if (json?.action === 'reject') {
    const note = String(json?.note || '').trim().slice(0, 300) || 'We could not find this number on the State Dental Council register. Please check it and your state.'
    patch = { verify_note: note, verified_at: null }
    fallback = null
  } else return NextResponse.json({ error: 'Bad action' }, { status: 400 })

  let { error } = await db.from('dentists').update(patch).eq('id', id)
  if (error && isMissingColumnError(error)) {
    if (!fallback) return NextResponse.json({ error: 'Run the verification SQL first.' }, { status: 503 })
    ;({ error } = await db.from('dentists').update(fallback).eq('id', id))
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
