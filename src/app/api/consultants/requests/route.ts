/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// POST /api/consultants/requests — a GP requests a visit from a consultant
// (or asks to send a patient to their clinic). The consultant gets the
// consultant_request_new WhatsApp template with Accept / Suggest another day
// / Can't this time buttons. Off until CONSULTANTS_ENABLED=true.
//
// Fees (3 Dec 2026): fee_lines = [{ name, qty, patient_fee?, ask? }] from the
// consultant's fee list. negotiate: true sends the GP's asks (and visit_ask)
// with consultant_fee_ask instead (Accept / Offer new price / Can't this time).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { looksIdentifying } from '@/lib/askDentistIn'
import { askTotalOf, buildLines, consultantsEnabled, listedTotalOf, loadViewerClinic, sendFeeAskWhatsApp, sendNewRequestWhatsApp } from '@/lib/consultants'
import { cleanRupees, type Fee } from '@/lib/consultantFees'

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
  let procedures = String(j.procedures || '').replace(/\s+/g, ' ').trim()
  const note = String(j.note || '').replace(/\s+/g, ' ').trim().slice(0, 300)
  const picked = Array.isArray(j.fee_lines) ? j.fee_lines : []
  if (procedures.length < 3 && picked.length) {
    procedures = picked.slice(0, 20).map((l: any) => `${Math.max(1, Math.round(Number(l?.qty) || 1))} × ${String(l?.name || '').slice(0, 60)}`).join(', ')
  }
  if (procedures.length < 3) return NextResponse.json({ error: 'Write what the visit is for, e.g. "2 RCTs (36, 46)".' }, { status: 400 })
  if (procedures.length > 200) return NextResponse.json({ error: 'Keep "What for" under 200 characters.' }, { status: 400 })
  if (looksIdentifying(`${procedures} ${note}`)) return NextResponse.json({ error: 'Please remove phone numbers, emails or ID numbers. Never add the patient’s name.' }, { status: 400 })
  const visitDate = typeof j.visit_date === 'string' && DATE.test(j.visit_date) ? j.visit_date : null
  const timeWindow = String(j.time_window || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null
  const xrays = (Array.isArray(j.xray_urls) ? j.xray_urls : []).map(String)
    .filter((u: string) => /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/.+\/consultant-requests\//.test(u)).slice(0, 4)

  const db = adminDb()
  const { data: prof, error: pErr } = await db.from('consultant_profiles').select('*').eq('dentist_id', consultantId).maybeSingle()
  if (pErr) return NextResponse.json({ error: isMissingColumnError(pErr) ? 'Consultant requests open soon.' : 'Could not send. Please try again.' }, { status: 503 })
  if (!prof || prof.paused || prof.active === false) return NextResponse.json({ error: 'This consultant is not taking requests right now.' }, { status: 409 })
  if (mode === 'send' && prof.takes_referrals === false) return NextResponse.json({ error: 'This consultant only visits clinics.' }, { status: 400 })
  const { data: cons } = await db.from('dentists').select('id, name, is_active, is_verified').eq('id', consultantId).maybeSingle()
  if (!cons || cons.is_active === false || !cons.is_verified) return NextResponse.json({ error: 'This consultant is not taking requests right now.' }, { status: 409 })

  const { count } = await db.from('consultant_requests').select('id', { count: 'exact', head: true })
    .eq('gp_id', viewer.id).gte('created_at', new Date(Date.now() - 86400000).toISOString())
  if ((count || 0) >= MAX_PER_DAY) return NextResponse.json({ error: 'You have sent a lot of requests today. Please try again tomorrow.' }, { status: 429 })

  // Fees: rebuilt from the consultant's own list, never trusted from the browser.
  const { data: feeRows, error: fErr } = await db.from('consultant_fees').select('name, fee_type, amount, unit').eq('consultant_id', consultantId).order('sort')
  const fees: Fee[] = (fErr ? [] : feeRows || []).map((f: any) => ({ name: f.name, type: f.fee_type === 'percent' ? 'percent' : 'fixed', amount: f.amount ?? null, unit: f.unit || 'per tooth' }))
  const negotiate = j.negotiate === true && prof.open_to_negotiation !== false
  const lines = buildLines(fees, picked, negotiate)
  const visitCharge = typeof prof.visit_charge === 'number' && prof.visit_charge > 0 ? prof.visit_charge : null
  const visitAsk = negotiate && visitCharge != null ? (cleanRupees(j.visit_ask, 50000) ?? visitCharge) : null
  const asking = negotiate && lines.length > 0
  const listed = listedTotalOf(lines, visitCharge)
  const askTotal = askTotalOf(lines, visitAsk)
  const offerNote = String(j.offer_note || '').replace(/\s+/g, ' ').trim().slice(0, 200) || null
  if (offerNote && looksIdentifying(offerNote)) return NextResponse.json({ error: 'Please remove phone numbers, emails or ID numbers from the note.' }, { status: 400 })

  const base = { gp_id: viewer.id, consultant_id: consultantId, mode, visit_date: visitDate, time_window: timeWindow, procedures, note: note || null, xray_urls: xrays }
  const withFees = lines.length
    ? { ...base, fee_lines: lines, visit_charge: visitCharge, visit_ask: visitAsk, listed_total: listed, fee_status: asking ? 'gp_asked' : 'listed', fee_round: asking ? 1 : 0 }
    : base
  let ins = await db.from('consultant_requests').insert(withFees).select('*').single()
  // Before the fees SQL runs, the request still goes (without fees).
  if (ins.error && lines.length && isMissingColumnError(ins.error)) ins = await db.from('consultant_requests').insert(base).select('*').single()
  const row = ins.data
  if (ins.error || !row) return NextResponse.json({ error: 'Could not send. Please try again.' }, { status: 500 })
  if (asking && row.fee_status === 'gp_asked') {
    await db.from('consultant_fee_offers').insert({
      request_id: row.id, by_role: 'gp', visit_charge: visitAsk, total: askTotal, note: offerNote,
      lines: lines.map(l => ({ name: l.name, type: l.type, qty: l.qty, patient_fee: l.patient_fee, amount: l.ask ?? l.amount })),
    })
  }

  const gp = await loadViewerClinic(viewer.id)
  const sent = !gp ? false
    : row.fee_status === 'gp_asked' ? await sendFeeAskWhatsApp(row, gp, { id: cons.id, name: cons.name }, lines, listed, askTotal)
    : await sendNewRequestWhatsApp(row, gp, { id: cons.id, name: cons.name })
  if (sent) await db.from('consultant_requests').update({ wa_sent: true }).eq('id', row.id)
  return NextResponse.json({ ok: true, id: row.id, whatsapp: sent })
}
