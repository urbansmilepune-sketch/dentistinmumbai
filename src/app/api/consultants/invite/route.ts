/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// POST /api/consultants/invite — invite a dentist who isn't on DentistIn:
// a GP invites their consultant, or a consultant invites a clinic they visit.
// Sends the consultant_invite template (MARKETING) with the inviter's
// personal invite link (/invite/<code>, so the join is credited to them).
// When an invited consultant later saves /consultants/setup, they are linked
// to the GP who invited them (api/consultants/profile).
import { NextRequest, NextResponse } from 'next/server'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { drName, cleanName } from '@/lib/dentistName'
import { getOrCreateInviteCode } from '@/lib/invites'
import { consultantsEnabled } from '@/lib/consultants'
import { sendWhatsAppTemplate } from '@/lib/whatsapp'

const MAX_PER_DAY = 10

export async function POST(request: NextRequest) {
  if (!consultantsEnabled()) return NextResponse.json({ error: 'Invites open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })
  const j = await request.json().catch(() => null) as Record<string, any> | null
  const name = cleanName(String(j?.name || '').replace(/\s+/g, ' ').trim()).slice(0, 60)
  const phone = String(j?.phone || '').replace(/\D/g, '').slice(-10)
  const role = j?.role === 'clinic' ? 'clinic' : 'consultant'
  const specialty = String(j?.specialty || '').slice(0, 40) || null
  if (name.length < 2) return NextResponse.json({ error: 'Write their name.' }, { status: 400 })
  if (!/^[6-9]\d{9}$/.test(phone)) return NextResponse.json({ error: 'Write a 10-digit mobile number.' }, { status: 400 })

  const db = adminDb()
  // Already on DentistIn? Then there is nothing to invite.
  const loose = `%${phone.split('').join('%')}%`
  const { data: rows } = await db.from('dentists').select('id, slug, name, phone, whatsapp').or(`phone.ilike.${loose},whatsapp.ilike.${loose}`).limit(10)
  const d10 = (v: unknown) => String(v || '').replace(/\D/g, '').slice(-10)
  const existing = ((rows || []) as Array<Record<string, any>>).find(d => d10(d.phone) === phone || d10(d.whatsapp) === phone)
  if (existing) {
    const { data: prof } = await db.from('consultant_profiles').select('dentist_id').eq('dentist_id', existing.id).maybeSingle()
    return NextResponse.json({ ok: true, already: true, name: drName(existing.name), slug: prof ? existing.slug : null })
  }

  const { count } = await db.from('consultant_invites').select('id', { count: 'exact', head: true })
    .eq('inviter_id', viewer.id).gte('created_at', new Date(Date.now() - 86400000).toISOString())
  if ((count || 0) >= MAX_PER_DAY) return NextResponse.json({ error: 'You can send 10 invites a day. Please try again tomorrow.' }, { status: 429 })

  const { data: row, error } = await db.from('consultant_invites').insert({ inviter_id: viewer.id, name, phone, role, specialty }).select('id').single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'You have already invited this number.' }, { status: 409 })
    if (isMissingColumnError(error)) return NextResponse.json({ error: 'Invites open soon.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  }

  const code = await getOrCreateInviteCode(viewer.id)
  const link = code ? `${NATIONAL_ORIGIN}/invite/${code}` : `${NATIONAL_ORIGIN}/join`
  const { data: me } = await db.from('dentists').select('clinic_name').eq('id', viewer.id).maybeSingle()
  const who = [drName(viewer.name), (me as any)?.clinic_name].filter(Boolean).join(' of ')
  const why = role === 'consultant'
    ? 'book your visits to their clinic. List your visit days once and get requests from clinics near you on WhatsApp'
    : 'send you visit requests for their clinic. Book their visits in one tap instead of calling'
  const res = await sendWhatsAppTemplate(`91${phone}`, 'consultant_invite', [name.split(' ')[0] || 'Doctor', who, why, link])
  if (res.success) await db.from('consultant_invites').update({ sent: true }).eq('id', row.id)
  return NextResponse.json({ ok: true, sent: res.success })
}
