/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// POST /api/consultants/profile — a dentist lists (or updates) themselves as
// a visiting consultant: specialties, visit days and areas, referrals, pause.
// Works before CONSULTANTS_ENABLED so the pilot consultants can set up first.
// Tables: supabase/migrations/20261201150000_visiting_consultants.sql.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { CONSULTANT_SPECIALTIES } from '@/lib/consultants'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const SLUGS = new Set<string>(CONSULTANT_SPECIALTIES.map(s => s.slug))

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })
  const j = await request.json().catch(() => null) as Record<string, any> | null
  if (!j) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  const specialties = (Array.isArray(j.specialties) ? j.specialties : []).map(String).filter((s: string) => SLUGS.has(s)).slice(0, 3)
  if (!specialties.length) return NextResponse.json({ error: 'Pick at least one specialty.' }, { status: 400 })
  const rawDays = Array.isArray(j.days) ? j.days.slice(0, 21) : []
  const days: Array<Record<string, unknown>> = []
  for (const d of rawDays) {
    const weekday = Number(d?.weekday)
    const area_name = String(d?.area_name || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    const start_time = String(d?.start_time || ''), end_time = String(d?.end_time || '')
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !area_name) continue
    if (!TIME.test(start_time) || !TIME.test(end_time) || start_time >= end_time) {
      return NextResponse.json({ error: 'Check the times: the end must be after the start.' }, { status: 400 })
    }
    const area_id = typeof d?.area_id === 'string' && /^[0-9a-f-]{36}$/i.test(d.area_id) ? d.area_id : null
    days.push({ consultant_id: viewer.id, weekday, area_name, area_id, start_time, end_time })
  }
  const takes_referrals = j.takes_referrals !== false
  if (!days.length && !takes_referrals) return NextResponse.json({ error: 'Add at least one visit day, or take referrals at your clinic.' }, { status: 400 })

  const db = adminDb()
  const { error } = await db.from('consultant_profiles').upsert({
    dentist_id: viewer.id, specialties, takes_referrals, paused: !!j.paused,
    note: String(j.note || '').replace(/\s+/g, ' ').trim().slice(0, 140) || null,
    updated_at: new Date().toISOString(),
  })
  if (error) {
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Consultant listing opens soon.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  }
  await db.from('consultant_visit_days').delete().eq('consultant_id', viewer.id)
  if (days.length) {
    const { error: dErr } = await db.from('consultant_visit_days').insert(days)
    if (dErr) return NextResponse.json({ error: 'Could not save your visit days. Please try again.' }, { status: 500 })
  }

  // GPs who invited this number from the consultant page now work with them.
  const { data: me } = await db.from('dentists').select('phone, whatsapp').eq('id', viewer.id).maybeSingle()
  const nums = [me?.phone, me?.whatsapp].map(p => String(p || '').replace(/\D/g, '').slice(-10)).filter(p => p.length === 10)
  if (nums.length) {
    const { data: inv } = await db.from('consultant_invites').select('inviter_id').in('phone', nums).eq('role', 'consultant')
    for (const i of (inv || []) as Array<{ inviter_id: string }>) {
      if (i.inviter_id === viewer.id) continue
      await db.from('consultant_links').upsert({ gp_id: i.inviter_id, consultant_id: viewer.id }, { onConflict: 'gp_id,consultant_id', ignoreDuplicates: true })
    }
  }
  return NextResponse.json({ ok: true, verified: viewer.is_verified })
}
