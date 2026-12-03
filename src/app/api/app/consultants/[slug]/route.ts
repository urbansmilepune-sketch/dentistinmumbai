// GET /api/app/consultants/<slug>  (React Native app, 3 Dec 2026)
// One consultant for the app's request screen: profile, visit days, the next
// visit slots, fees (fixed ₹ or %), visit charge and whether they are open to
// negotiation. The request itself goes to POST /api/consultants/requests.

import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { WEEKDAYS, consultantsEnabled, fmtDate, fmtWindow, loadConsultantBySlug, loadViewerClinic, slotsFor, specialtyLabel } from '@/lib/consultants'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  if (!consultantsEnabled()) return fail('Consultant requests open soon.', 503)
  const { slug } = await ctx.params
  const clinic = await loadViewerClinic(me.id)
  const { card, paused } = await loadConsultantBySlug(String(slug).slice(0, 120), clinic)
  if (!card) return fail('Consultant not found.', 404)
  const { slots } = slotsFor(card.days, clinic, 3)
  return NextResponse.json({
    id: card.id, slug: card.slug, name: card.name, photo: card.photo, qualifications: card.qualifications,
    specialties: card.specialties.map(specialtyLabel), note: card.note,
    self: card.id === me.id, paused,
    gpCount: card.gpCount, caseCount: card.caseCount, km: card.km,
    days: card.days.map(d => ({ day: WEEKDAYS[d.weekday], area: d.area_name, window: fmtWindow(d.start_time, d.end_time) })),
    takesReferrals: card.takes_referrals, clinicName: card.clinic_name, areaName: card.area_name,
    slots: slots.map(s => ({ date: s.date, label: fmtDate(s.date), window: s.window, area: s.area })),
    fees: card.fees, visitCharge: card.visitCharge, openToNegotiation: card.openToNegotiation,
    clinicLabel: [clinic?.clinic_name, clinic?.area_name].filter(Boolean).join(', '),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
