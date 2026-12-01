/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// POST /api/consultants/requests — a GP requests a visit from a consultant
// (or asks to send a patient to their clinic). The consultant gets the
// consultant_request_new WhatsApp template with Accept / Suggest another day
// / Can't this time buttons. Off until CONSULTANTS_ENABLED=true.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { looksIdentifying } from '@/lib/askDentistIn'
import { consultantsEnabled, loadViewerClinic, sendNewRequestWhatsApp } from '@/lib/consultants'

const MAX_PER_DAY = 20
const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function POST(request: NextRequest) {
  if (!consultantsEnabled()) return NextResponse.json({ error: 'Consultant requests open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })
  const j = await request.json().catch(() => null) as Record<string, any> | null
  if (!j) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  const consultantId = String(j.consultant_id || '')
  if (!/^[0-9a-f-]{36}$/i.test(consultantId) || consultantId === viewer.id) return NextResponse.json({ error: 'Pick a consultant.' }, { status: 400 })
  const mode = j.mode === 'send' ? 'send' : 'visit'
  const procedures = String(j.procedures || '').replace(/\s+/g, ' ').trim()
  const note = String(j.note || '').replace(/\s+/g, ' ').trim().slice(0, 300)
  if (procedures.length < 3) return NextResponse.json({ error: 'Write what the visit is for, e.g. "2 RCTs (36, 46)".' }, { status: 400 })
  if (procedures.length > 200) return NextResponse.json({ error: 'Keep "What for" under 200 characters.' }, { status: 400 })
  if (looksIdentifying(`${procedures} ${note}`)) return NextResponse.json({ error: 'Please remove phone numbers, emails or ID numbers. Never add the patient’s name.' }, { status: 400 })
  const visitDate = typeof j.visit_date === 'string' && DATE.test(j.visit_date) ? j.visit_date : null
  const timeWindow = String(j.time_window || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null
  const xrays = (Array.isArray(j.xray_urls) ? j.xray_urls : []).map(String)
    .filter((u: string) => /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/.+\/consultant-requests\//.test(u)).slice(0, 4)

  const db = adminDb()
  const { data: prof, error: pErr } = await db.from('consultant_profiles').select('dentist_id, paused, takes_referrals').eq('dentist_id', consultantId).maybeSingle()
  if (pErr) return NextResponse.json({ error: isMissingColumnError(pErr) ? 'Consultant requests open soon.' : 'Could not send. Please try again.' }, { status: 503 })
  if (!prof || prof.paused) return NextResponse.json({ error: 'This consultant is not taking requests right now.' }, { status: 409 })
  if (mode === 'send' && prof.takes_referrals === false) return NextResponse.json({ error: 'This consultant only visits clinics.' }, { status: 400 })
  const { data: cons } = await db.from('dentists').select('id, name, is_active, is_verified').eq('id', consultantId).maybeSingle()
  if (!cons || cons.is_active === false || !cons.is_verified) return NextResponse.json({ error: 'This consultant is not taking requests right now.' }, { status: 409 })

  const { count } = await db.from('consultant_requests').select('id', { count: 'exact', head: true })
    .eq('gp_id', viewer.id).gte('created_at', new Date(Date.now() - 86400000).toISOString())
  if ((count || 0) >= MAX_PER_DAY) return NextResponse.json({ error: 'You have sent a lot of requests today. Please try again tomorrow.' }, { status: 429 })

  const { data: row, error } = await db.from('consultant_requests').insert({
    gp_id: viewer.id, consultant_id: consultantId, mode, visit_date: visitDate, time_window: timeWindow,
    procedures, note: note || null, xray_urls: xrays,
  }).select('*').single()
  if (error || !row) return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })

  const gp = await loadViewerClinic(viewer.id)
  const sent = gp ? await sendNewRequestWhatsApp(row, gp, { id: cons.id, name: cons.name }) : false
  if (sent) await db.from('consultant_requests').update({ wa_sent: true }).eq('id', row.id)
  return NextResponse.json({ ok: true, id: row.id, whatsapp: sent })
}
