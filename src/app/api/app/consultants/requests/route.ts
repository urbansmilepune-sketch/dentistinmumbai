/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// GET /api/app/consultants/requests  (React Native app, 3 Dec 2026)
// Requests to me (as a consultant) and from me (as a GP), with the fee on
// each, the ask / new-price history, and the other dentist's number once the
// visit is confirmed (or after the last round, to settle it on a call).
// Answers go to POST /api/consultants/requests/<id>, like the website.

import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { isMissingColumnError } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { consultantsEnabled, prettyPhone, readLines, whenLine } from '@/lib/consultants'
import { MAX_ROUNDS } from '@/lib/consultantFees'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  if (!consultantsEnabled()) return NextResponse.json({ enabled: false, toMe: [], sent: [], isConsultant: false })
  const [mine, toMe, prof] = await Promise.all([
    db.from('consultant_requests').select('*').eq('gp_id', me.id).order('created_at', { ascending: false }).limit(30),
    db.from('consultant_requests').select('*').eq('consultant_id', me.id).order('created_at', { ascending: false }).limit(30),
    db.from('consultant_profiles').select('dentist_id').eq('dentist_id', me.id).maybeSingle(),
  ])
  if (isMissingColumnError(mine.error)) return NextResponse.json({ enabled: false, toMe: [], sent: [], isConsultant: false })
  const sent = (mine.data || []) as Array<Record<string, any>>
  const incoming = (toMe.data || []) as Array<Record<string, any>>
  const ids = Array.from(new Set([...sent.map(r => r.consultant_id), ...incoming.map(r => r.gp_id)]))
  const { data: people } = ids.length ? await db.from('dentists').select('id, name, slug, clinic_name, phone, whatsapp, areas(name)').in('id', ids) : { data: [] }
  const byId = new Map(((people || []) as Array<Record<string, any>>).map(p => {
    const area = Array.isArray(p.areas) ? p.areas[0] : p.areas
    return [p.id, { name: drName(p.name), slug: p.slug, clinic: [p.clinic_name, area?.name].filter(Boolean).join(', '), clinic_name: p.clinic_name || null, area_name: area?.name || null, num: prettyPhone(p.whatsapp || p.phone) }]
  }))
  const reqIds = [...sent, ...incoming].filter(r => r.fee_status).map(r => r.id)
  const { data: offerRows } = reqIds.length
    ? await db.from('consultant_fee_offers').select('request_id, by_role, total, note').in('request_id', reqIds).order('created_at')
    : { data: [] }
  const offersOf = new Map<string, Array<{ by: string; total: number; note: string | null }>>()
  for (const o of (offerRows || []) as Array<Record<string, any>>) offersOf.set(o.request_id, [...(offersOf.get(o.request_id) || []), { by: o.by_role, total: o.total, note: o.note || null }])

  const shape = (r: Record<string, any>, side: 'gp' | 'consultant') => {
    const other = byId.get(side === 'gp' ? r.consultant_id : r.gp_id)
    const callTime = r.status === 'sent' && r.fee_status === 'consultant_offered' && (r.fee_round || 0) >= MAX_ROUNDS
    const gpPlace = side === 'consultant' ? other : null
    return {
      id: r.id, status: r.status, mode: r.mode,
      other: { name: other?.name || 'Dentist', slug: other?.slug || null, clinic: other?.clinic || '' },
      when: side === 'gp' ? whenLine(r as any).replace('patient to your clinic', 'patient to their clinic') : whenLine(r as any, gpPlace || undefined),
      procedures: r.procedures, note: r.note || null, xrays: r.xray_urls || [],
      suggestedDay: r.suggested_day || null, rating: side === 'gp' ? r.gp_rating || null : null,
      number: (r.status === 'accepted' || callTime) ? other?.num || null : null, callTime,
      fee: r.fee_status ? {
        status: r.fee_status, lines: readLines(r.fee_lines), round: r.fee_round || 0,
        visitCharge: typeof r.visit_charge === 'number' ? r.visit_charge : null,
        visitAsk: typeof r.visit_ask === 'number' ? r.visit_ask : null,
        listedTotal: typeof r.listed_total === 'number' ? r.listed_total : null,
        agreedTotal: typeof r.agreed_total === 'number' ? r.agreed_total : null,
        history: offersOf.get(r.id) || [],
      } : null,
    }
  }
  return NextResponse.json({
    enabled: true, maxRounds: MAX_ROUNDS, isConsultant: !!prof.data,
    toMe: incoming.map(r => shape(r, 'consultant')),
    sent: sent.map(r => shape(r, 'gp')),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
