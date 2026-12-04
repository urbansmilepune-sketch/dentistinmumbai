// GET /api/app/patients/[id]/timeline  (React Native app, Phase 2, Dec 2026)
// Everything for one patient in one scroll, newest first: appointments,
// visits, prescriptions, bills, treatment plans, consent forms and X-rays /
// photos. The same tables as the dashboard's Treatment History page, read
// through RLS as the dentist and scoped to the dentist's id. Any table that
// can't be read (a team member's role, or a table not on this database) is
// just left out.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Ev = { id: string; kind: 'appointment' | 'visit' | 'prescription' | 'bill' | 'plan' | 'consent' | 'image'; at: string; title: string; detail: string | null; ref?: string; image?: string }

const inr = (n: unknown) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`
const day = (v: unknown) => String(v || '').slice(0, 10)
const cap = (v: unknown) => { const t = String(v || '').replace(/_/g, ' ').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : '' }
type Rows = Array<Record<string, unknown>>

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Patient not found.', 404)
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  const { supabase, dentist } = c
  const { data: p } = await supabase.from('patients').select('id, name, phone').eq('id', id).eq('dentist_id', dentist.id).maybeSingle()
  if (!p) return fail('Patient not found.', 404)
  const [appts, visits, rx, bills, plans, consents, images] = await Promise.all([
    supabase.from('appointments').select('id, appt_date, time_slot, status, treatments(name)').eq('dentist_id', dentist.id).eq('patient_id', id).order('appt_date', { ascending: false }).limit(100),
    supabase.from('visits').select('id, visit_date, chief_complaint, treatment_done').eq('dentist_id', dentist.id).eq('patient_id', id).limit(200),
    supabase.from('prescriptions').select('id, created_at, template_used, medicines').eq('dentist_id', dentist.id).eq('patient_id', id).limit(200),
    supabase.from('invoices').select('id, invoice_no, invoice_date, total, payment_status').eq('dentist_id', dentist.id).eq('patient_id', id).limit(200),
    supabase.from('treatment_plans').select('id, title, status, created_at').eq('dentist_id', dentist.id).eq('patient_id', id).limit(100),
    supabase.from('consent_forms').select('id, form_type, form_title, status, patient_signature, signed_at, sent_at, created_at').eq('dentist_id', dentist.id).eq('patient_id', id).limit(100),
    supabase.from('patient_images').select('id, image_url, image_type, tooth_numbers, notes, taken_date, created_at').eq('dentist_id', dentist.id).eq('patient_id', id).limit(200),
  ])
  const ev: Ev[] = []
  for (const a of (appts.data || []) as Rows) {
    const t = Array.isArray(a.treatments) ? a.treatments[0] : a.treatments
    ev.push({ id: `a:${a.id}`, kind: 'appointment', at: day(a.appt_date), title: (t as { name?: string } | null)?.name || 'Appointment', detail: [a.time_slot, cap(a.status)].filter(Boolean).join(' · ') || null })
  }
  for (const v of (visits.data || []) as Rows) {
    ev.push({ id: `v:${v.id}`, kind: 'visit', at: day(v.visit_date), title: 'Visit', detail: [v.chief_complaint ? `Complaint: ${v.chief_complaint}` : null, v.treatment_done].filter(Boolean).join('\n') || null })
  }
  for (const r of (rx.data || []) as Rows) {
    const meds = Array.isArray(r.medicines) ? (r.medicines as Array<{ name?: string }>) : []
    ev.push({ id: `r:${r.id}`, kind: 'prescription', at: day(r.created_at), title: (r.template_used as string) || 'Prescription', detail: meds.map(m => m.name).filter(Boolean).join(', ') || null })
  }
  for (const b of (bills.data || []) as Rows) {
    const paid = b.payment_status === 'paid'
    ev.push({ id: `b:${b.id}`, kind: 'bill', at: day(b.invoice_date), title: `Bill ${inr(b.total)}`, detail: [b.invoice_no, paid ? 'Paid' : b.payment_status === 'overdue' ? 'Overdue' : 'Unpaid'].filter(Boolean).join(' · '), ref: b.id as string })
  }
  for (const t of (plans.data || []) as Rows) {
    ev.push({ id: `p:${t.id}`, kind: 'plan', at: day(t.created_at), title: (t.title as string) || 'Treatment Plan', detail: cap(t.status) || null })
  }
  for (const f of (consents.data || []) as Rows) {
    const signed = f.status === 'signed' || !!f.patient_signature
    ev.push({ id: `c:${f.id}`, kind: 'consent', at: day(f.signed_at || f.sent_at || f.created_at), title: `Consent: ${(f.form_title as string) || (f.form_type as string) || 'Form'}`, detail: signed ? 'Signed' : f.status === 'sent' ? 'Sent on WhatsApp' : 'Not signed yet' })
  }
  for (const x of (images.data || []) as Rows) {
    const type = String(x.image_type || 'image')
    const label = type === 'photo_before' ? 'Before Photo' : type === 'photo_after' ? 'After Photo' : type === 'other' ? 'Picture' : `${type.toUpperCase()} X-ray`
    ev.push({ id: `i:${x.id}`, kind: 'image', at: day(x.taken_date || x.created_at), title: label + (x.tooth_numbers ? ` · Tooth ${x.tooth_numbers}` : ''), detail: (x.notes as string) || null, image: x.image_url as string })
  }
  ev.sort((a, b) => b.at.localeCompare(a.at))
  return NextResponse.json({ name: p.name || 'Patient', events: ev }, { headers: { 'Cache-Control': 'no-store' } })
}
