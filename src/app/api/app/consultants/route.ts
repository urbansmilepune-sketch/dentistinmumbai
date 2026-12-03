// GET /api/app/consultants?s=endodontics  (React Native app, 3 Dec 2026)
// Find a visiting consultant: verified consultants of one specialty in the
// dentist's city, in the same order as the website (visits your area, next
// visit, distance; never fees, never paid). Each card carries its fees.

import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { CONSULTANT_SPECIALTIES, WEEKDAYS, consultantsEnabled, fmtDate, listConsultants, loadViewerClinic } from '@/lib/consultants'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const specialties = CONSULTANT_SPECIALTIES.map(s => ({ slug: s.slug, short: s.short, label: s.label }))
  if (!consultantsEnabled()) return NextResponse.json({ enabled: false, specialties, items: [] })
  const want = request.nextUrl.searchParams.get('s')
  const spec = CONSULTANT_SPECIALTIES.find(s => s.slug === want)?.slug || 'endodontics'
  const clinic = await loadViewerClinic(me.id)
  const { ready, items } = clinic ? await listConsultants(clinic, spec) : { ready: true, items: [] }
  return NextResponse.json({
    enabled: ready,
    specialty: spec,
    specialties,
    near: [clinic?.clinic_name, clinic?.area_name].filter(Boolean).join(', '),
    items: items.map(c => ({
      id: c.id, slug: c.slug, name: c.name, photo: c.photo, qualifications: c.qualifications,
      km: c.km, gpCount: c.gpCount, visitsYourArea: c.visitsYourArea,
      next: c.next ? { date: fmtDate(c.next.date), window: c.next.window, area: c.next.area } : null,
      visitDays: Array.from(new Set(c.days.map(d => WEEKDAYS[d.weekday]))),
      takesReferrals: c.takes_referrals,
      fees: c.fees.filter(f => f.amount != null).slice(0, 2),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
