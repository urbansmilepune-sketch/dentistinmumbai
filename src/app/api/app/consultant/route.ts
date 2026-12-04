/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// GET /api/app/consultant  (React Native app, 3 Dec 2026)
// The signed-in dentist's own consultant profile for the app's Me tab →
// Consultant profile screen: on/off, specialties, fees (fixed ₹ or %), visit
// charge, open to negotiation, pause, and the visit days (read only here;
// they are edited on the website). Saving goes to POST /api/consultants/profile
// with keep_days: true. Works before CONSULTANTS_ENABLED, like the setup page.

import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { isMissingColumnError } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { CONSULTANT_SPECIALTIES, WEEKDAYS, fmtWindow } from '@/lib/consultantSpecialties'
import { presetsFor } from '@/lib/consultantFees'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const [prof, days, fees, d] = await Promise.all([
    db.from('consultant_profiles').select('*').eq('dentist_id', me.id).maybeSingle(),
    db.from('consultant_visit_days').select('*').eq('consultant_id', me.id).order('weekday'),
    db.from('consultant_fees').select('name, fee_type, amount, unit').eq('consultant_id', me.id).order('sort'),
    db.from('dentists').select('is_verified').eq('id', me.id).maybeSingle(),
  ])
  if (prof.error && isMissingColumnError(prof.error)) return NextResponse.json({ ready: false })
  const p = prof.data as Record<string, any> | null
  const specialties: string[] = p?.specialties || []
  const savedFees = (fees.error ? [] : fees.data || []).map((f: any) => ({ name: f.name, type: f.fee_type === 'percent' ? 'percent' : 'fixed', amount: f.amount ?? null, unit: f.unit || 'per tooth' }))
  return NextResponse.json({
    ready: true,
    feesReady: !fees.error,
    saved: !!p,
    verified: !!(d.data as any)?.is_verified,
    specialtyOptions: CONSULTANT_SPECIALTIES.map(s => ({ slug: s.slug, label: s.label })),
    profile: {
      active: p ? p.active !== false : true,
      specialties,
      takesReferrals: p ? p.takes_referrals !== false : true,
      paused: !!p?.paused,
      note: p?.note || '',
      visitCharge: typeof p?.visit_charge === 'number' && p.visit_charge > 0 ? p.visit_charge : null,
      openToNegotiation: p?.open_to_negotiation !== false,
    },
    fees: savedFees.length ? savedFees : presetsFor(specialties),
    feesAreSamples: !savedFees.length,
    days: ((days.data || []) as Array<Record<string, any>>).map(v => ({ day: WEEKDAYS[v.weekday] || '', area: v.area_name, window: fmtWindow(v.start_time, v.end_time) })),
    // Raw rows so the app can edit visit days itself (4 Dec 2026).
    dayRows: ((days.data || []) as Array<Record<string, any>>).map(v => ({ weekday: v.weekday, area_name: v.area_name, area_id: v.area_id || null, start_time: String(v.start_time || '').slice(0, 5), end_time: String(v.end_time || '').slice(0, 5) })),
    setupUrl: `${NATIONAL_ORIGIN}/consultants/setup`,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
