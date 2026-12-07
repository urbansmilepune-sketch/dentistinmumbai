// /api/app/visit  (React Native app, Dec 2026)
// The app's "Start visit", the same records the dashboard's visit screen
// (dashboard/visit/[patientId]) writes, through RLS as the dentist.
//
// GET  ?patientId=  → what the form needs: the patient's allergies, the
//      complaint from today's tablet check-in, diagnoses, treatments with the
//      clinic's own fees, prescription templates (allergy swaps applied) and
//      the consultation fee.
// POST { patientId, complaint, teeth[], diagnoses[], done[], medicines[],
//        advice, rxName, next: { mode: 'none'|'book'|'remind', date, time } }
//      → chart, prescription, next sitting or WhatsApp reminder, visit note,
//      check-in marked seen. Returns the bill lines to suggest and the
//      WhatsApp summary for the patient. Today's confirmed booking for the
//      patient is marked Done (closed = how many). The app then calls the existing
//      notify and review-request routes, like the dashboard does.
// Treatment plans are still made on the dashboard (not in this version).
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'
import { normaliseSlot, slotLabel } from '@/lib/clinicSlots'
import {
  DIAGNOSES, DIAGNOSIS_PLAIN, DIAGNOSIS_TO_CONDITION, RX_TEMPLATES, TREATMENTS, applyAllergySwaps,
  complaintSummary, generateApptRef, istTodayIso, prettyDate, suggestDiagnoses, suggestTreatments,
  type IntakeComplaint, type Medicine,
} from '@/lib/visitFlow'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALL_TEETH = new Set([11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48])

function allergyText(v: unknown): string {
  if (Array.isArray(v)) return v.map(String).join(', ').trim()
  const s = String(v ?? '').trim()
  return /^(none|no|nil|na|n\/a|-)$/i.test(s) ? '' : s
}

function startOfDayIstIso(today: string): string {
  return new Date(`${today}T00:00:00+05:30`).toISOString()
}

type Clinic = NonNullable<Awaited<ReturnType<typeof appClinicClient>>>

async function waitingIntake(c: Clinic, patientId: string, today: string) {
  const { data, error } = await c.supabase.from('patient_intakes').select('id, complaint, status, created_at')
    .eq('dentist_id', c.dentist.id).eq('patient_id', patientId).eq('status', 'waiting')
    .gte('created_at', startOfDayIstIso(today)).order('created_at', { ascending: false }).limit(1)
  // patient_intakes may not exist on every database: the visit still works.
  if (error) return null
  return (data?.[0] as { id: string; complaint: IntakeComplaint | null } | undefined) ?? null
}

export async function GET(request: NextRequest) {
  const patientId = request.nextUrl.searchParams.get('patientId') || ''
  if (!UUID.test(patientId)) return fail('Patient not found.', 404)
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { supabase, dentist } = c
  const today = istTodayIso()

  const [pt, me, fees, emr, intake] = await Promise.all([
    supabase.from('patients').select('id, name, phone, allergies').eq('id', patientId).eq('dentist_id', dentist.id).maybeSingle(),
    supabase.from('dentists').select('consultation_fee').eq('id', dentist.id).maybeSingle(),
    supabase.from('dentist_treatments').select('fee_from, treatments(name)').eq('dentist_id', dentist.id),
    supabase.from('emr_templates').select('name, sections_json, advice').eq('dentist_id', dentist.id),
    waitingIntake(c, patientId, today),
  ])
  if (pt.error || !pt.data) return fail('Patient not found.', 404)
  const allergies = allergyText(pt.data.allergies)

  // The clinic's own fee for each treatment, matched by name like the dashboard.
  const fee: Record<string, number> = {}
  for (const r of (fees.data || []) as Array<{ fee_from: number | null; treatments: { name: string | null } | { name: string | null }[] | null }>) {
    const t = Array.isArray(r.treatments) ? r.treatments[0] : r.treatments
    const n = String(t?.name || '').toLowerCase()
    const f = Number(r.fee_from || 0)
    if (!n || !f) continue
    for (const def of TREATMENTS) if (!fee[def.name] && def.match.some(m => n.includes(m))) fee[def.name] = f
  }

  const mine = ((emr.data || []) as Array<{ name: string; sections_json: { medications?: Medicine[] } | null; advice: string | null }>)
    .map(r => ({ name: r.name, medicines: (Array.isArray(r.sections_json?.medications) ? r.sections_json!.medications! : []).filter(m => m?.name?.trim()), advice: r.advice || undefined, mine: true }))
    .filter(t => t.medicines.length)
  const templates = [...mine, ...RX_TEMPLATES].map(t => {
    const swapped = applyAllergySwaps(t.medicines, allergies)
    return { name: t.name, medicines: swapped.medicines, advice: t.advice || '', notes: swapped.notes, mine: !!('mine' in t && t.mine) }
  })

  const complaint = intake?.complaint ?? null
  return NextResponse.json({
    today,
    patient: { id: pt.data.id, name: pt.data.name || 'Patient', phone: pt.data.phone || null, allergies: allergies || null },
    checkIn: complaint ? complaintSummary(complaint) : null,
    suggestedDiagnoses: suggestDiagnoses(complaint),
    diagnoses: DIAGNOSES,
    treatmentsFor: Object.fromEntries(DIAGNOSES.map(d => [d, suggestTreatments([d])])),
    treatments: TREATMENTS.map(t => ({ name: t.name, perTooth: t.perTooth, fee: fee[t.name] || 0 })),
    templates,
    consultationFee: Number(me.data?.consultation_fee || 0),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

function cleanMedicines(v: unknown): Medicine[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, 20).map(m => {
    const o = (m || {}) as Record<string, unknown>
    const s = (k: string) => String(o[k] ?? '').trim().slice(0, 120)
    return { name: s('name'), dosage: s('dosage'), frequency: s('frequency'), duration: s('duration'), instructions: s('instructions') || undefined }
  }).filter(m => m.name)
}

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { supabase, dentist } = c
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  const patientId = String(b?.patientId || '')
  if (!UUID.test(patientId)) return fail('Patient not found.', 404)
  const today = istTodayIso()

  const { data: patient } = await supabase.from('patients').select('id, name, phone')
    .eq('id', patientId).eq('dentist_id', dentist.id).maybeSingle()
  if (!patient) return fail('Patient not found.', 404)

  const list = (v: unknown) => (Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : [])
  const complaint = String(b?.complaint || '').trim().slice(0, 500)
  const teeth = [...new Set((Array.isArray(b?.teeth) ? b!.teeth as unknown[] : []).map(Number).filter(n => ALL_TEETH.has(n)))]
  const dx = list(b?.diagnoses).filter(d => DIAGNOSES.includes(d))
  const done = list(b?.done).filter(n => TREATMENTS.some(t => t.name === n))
  const meds = cleanMedicines(b?.medicines)
  const advice = String(b?.advice || '').trim().slice(0, 1000)
  const rxName = String(b?.rxName || '').trim().slice(0, 80)
  const nextIn = (b?.next || {}) as Record<string, unknown>
  const mode = nextIn.mode === 'book' || nextIn.mode === 'remind' ? nextIn.mode : 'none'
  const nextDate = String(nextIn.date || '')
  const nextSlot = normaliseSlot(nextIn.time)
  if (mode !== 'none' && (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate) || nextDate < today)) return fail('Pick a day for the next visit.', 400)
  if (mode === 'book' && !nextSlot) return fail('Pick a time for the next visit.', 400)
  if (done.some(n => TREATMENTS.find(t => t.name === n)!.perTooth) && !teeth.length) return fail('Add the tooth number for the treatment done.', 400)

  const warnings: string[] = []
  const toothLabel = teeth.join(', ')

  // Chart: one condition per tooth, same delete-then-insert rule as the dashboard.
  const cond = dx.map(d => DIAGNOSIS_TO_CONDITION[d]).find(Boolean)
  if (cond && teeth.length) {
    const { error: delErr } = await supabase.from('dental_chart_entries').delete().eq('patient_id', patientId).eq('dentist_id', dentist.id).in('tooth_number', teeth)
    if (delErr) warnings.push('The tooth chart was not updated.')
    else {
      const { error: insErr } = await supabase.from('dental_chart_entries').insert(teeth.map(n => ({ patient_id: patientId, dentist_id: dentist.id, tooth_number: n, condition: cond, notes: dx.join(', ') })))
      if (insErr) warnings.push('The tooth chart was not updated.')
    }
  }

  let rxId: string | null = null
  if (meds.length) {
    const { data: rx, error } = await supabase.from('prescriptions').insert({
      patient_id: patientId, dentist_id: dentist.id, medicines: meds,
      instructions: advice || null, template_used: rxName || 'Prescription',
    }).select('id').single()
    if (error || !rx) warnings.push('The prescription was not saved. Add it from the dashboard.')
    else rxId = rx.id as string
  }

  const nextNote = done[0] || 'Follow-up'
  let nextLine = ''
  let apptId: string | null = null
  if (mode === 'book') {
    const { data: appt, error } = await supabase.from('appointments').insert({
      dentist_id: dentist.id, patient_id: patientId, patient_name: patient.name, patient_phone: patient.phone,
      appt_date: nextDate, time_slot: nextSlot, status: 'confirmed', notes: nextNote, reference_no: generateApptRef(),
    }).select('id').single()
    if (error || !appt) warnings.push(error?.code === '23505' ? `${prettyDate(nextDate)} at that time is already booked. Book the next visit from the Clinic tab.` : 'The next visit was not booked. Book it from the Clinic tab.')
    else { apptId = appt.id as string; nextLine = `Next visit: ${prettyDate(nextDate)}, ${slotLabel(nextSlot)}.` }
  } else if (mode === 'remind') {
    const { error } = await supabase.from('recall_reminders').insert({
      patient_id: patientId, dentist_id: dentist.id, reminder_type: 'follow_up', due_date: nextDate,
      status: 'pending', message_channel: 'whatsapp', notes: `Follow-up: ${nextNote}`,
    })
    if (error) warnings.push('The WhatsApp reminder was not set. Add it from Recalls.')
  }

  const doneText = done.map(n => (TREATMENTS.find(t => t.name === n)!.perTooth && toothLabel ? `${n} (${toothLabel})` : n))
  const { data: visit, error: vErr } = await supabase.from('visits').insert({
    patient_id: patientId, dentist_id: dentist.id, visit_date: today,
    chief_complaint: complaint || null,
    clinical_findings: dx.length ? `${toothLabel ? `${toothLabel}: ` : ''}${dx.join(', ')}` : null,
    treatment_done: doneText.length ? doneText.join('; ') : 'Consultation',
    next_appointment_recommended: mode === 'none' ? null : nextDate,
    next_appointment_notes: mode === 'remind' ? `Reminder: ${nextNote}` : mode === 'book' ? nextNote : null,
  }).select('id').single()
  if (vErr || !visit) return fail('The visit note was not saved. Please try again.', 500)

  // Saving the visit closes today's booking for this patient (7 Dec 2026),
  // so Clinic shows Done and Home stops showing them as Next. Written
  // directly, not through the appointments route, so it sends no second
  // review request (the app asks for one only when the dentist leaves it on).
  let closed = 0
  {
    let q = supabase.from('appointments').update({ status: 'completed' })
      .eq('dentist_id', dentist.id).eq('patient_id', patientId).eq('appt_date', today).eq('status', 'confirmed')
    if (apptId) q = q.neq('id', apptId)
    const { data: done, error } = await q.select('id')
    if (error) warnings.push('Today\'s appointment was not marked Done. Swipe it Done on Clinic.')
    else closed = (done || []).length
  }

  const intake = await waitingIntake(c, patientId, today)
  if (intake) {
    const { error } = await supabase.from('patient_intakes').update({ status: 'seen', seen_at: new Date().toISOString(), visit_id: visit.id }).eq('id', intake.id)
    if (error) warnings.push('The waiting list was not updated.')
  }

  // Suggested bill: today's treatments at the clinic's fees, else consultation.
  const { data: feeRows } = await supabase.from('dentist_treatments').select('fee_from, treatments(name)').eq('dentist_id', dentist.id)
  const fee = (name: string) => {
    const def = TREATMENTS.find(t => t.name === name)!
    for (const r of (feeRows || []) as Array<{ fee_from: number | null; treatments: { name: string | null } | { name: string | null }[] | null }>) {
      const t = Array.isArray(r.treatments) ? r.treatments[0] : r.treatments
      const n = String(t?.name || '').toLowerCase()
      if (n && Number(r.fee_from) > 0 && def.match.some(m => n.includes(m))) return Number(r.fee_from)
    }
    return 0
  }
  const bill = done.map((n, i) => {
    const per = TREATMENTS.find(t => t.name === n)!.perTooth
    const f = fee(n)
    return { name: doneText[i], amount: f ? f * (per ? Math.max(1, teeth.length) : 1) : 0 }
  })
  const { data: clinicRow } = await supabase.from('dentists').select('consultation_fee, clinic_name, name').eq('id', dentist.id).maybeSingle()
  if (!bill.length) bill.push({ name: 'Consultation', amount: Number(clinicRow?.consultation_fee || 0) })

  // WhatsApp summary for the patient. Medicines are written out in full: the
  // prescription page needs the dentist's sign-in, so a link would not open.
  const clinic = clinicRow?.clinic_name || clinicRow?.name || 'the clinic'
  const lines: string[] = [`Hi ${String(patient.name || '').split(/\s+/)[0]}, from ${clinic}.`]
  if (dx.length) lines.push(`What we found${toothLabel ? ` (tooth ${toothLabel})` : ''}: ${dx.map(d => DIAGNOSIS_PLAIN[d] || d).join(', ')}.`)
  if (doneText.length) lines.push(`Done today: ${doneText.join(', ')}.`)
  if (meds.length) {
    lines.push('Your medicines:')
    for (const m of meds) lines.push(`• ${[m.name, m.dosage, m.frequency, m.duration ? `for ${m.duration}` : '', m.instructions ? `(${m.instructions})` : ''].filter(Boolean).join(' ')}`)
  }
  if (advice) lines.push(advice)
  if (nextLine) lines.push(nextLine)

  return NextResponse.json({ ok: true, visitId: visit.id, rxId, apptId, closed, bill, message: lines.join('\n'), warnings })
}
