// Help in a crisis (6 Dec 2026, features dentists will love, batch 3).
//
// A dentist with a broken compressor, a sick day or another emergency posts
// once; colleagues in the same city offer help (lend equipment or cover a
// day). The request shows city and area only. Phone numbers are shared
// only after the asker accepts an offer, and then only between those two.
// Requests close themselves after 14 days. Tables: help_requests,
// help_offers (SQL dentists-love/3).

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { loadBlockedIds } from '@/lib/blocks'

/* eslint-disable @typescript-eslint/no-explicit-any */

import { HELP_KINDS, type HelpKind } from '@/lib/helpKinds'
export { HELP_KINDS, type HelpKind }
export const OPEN_DAYS = 14

export interface HelpPerson { id: string; name: string; slug: string; photo: string | null; phone: string | null }
export interface HelpRequestView {
  id: string; kind: HelpKind; kindLabel: string; body: string; place: string; area: string | null; neededBy: string | null
  createdAt: string; status: 'open' | 'resolved' | 'closed'; offers: number
  requester: HelpPerson
  mine: boolean
  /** The viewer's own offer on it, if any. */
  myOffer: { status: 'offered' | 'accepted' } | null
  /** For the asker: every offer. Phones only on accepted ones. */
  offerList: Array<{ id: string; note: string | null; status: 'offered' | 'accepted'; by: HelpPerson }>
}

function person(d: any, showPhone: boolean): HelpPerson {
  return { id: d?.id, name: drName(d?.name), slug: d?.slug || '', photo: shownPhoto(d), phone: showPhone ? (d?.whatsapp || d?.phone || null) : null }
}

const PEOPLE = 'id, name, slug, profile_photo, network_privacy, phone, whatsapp, is_active'

export async function loadHelp(viewer: { id: string; city: string | null }, db: SupabaseClient = adminDb()): Promise<{ requests: HelpRequestView[]; enabled: boolean }> {
  const since = new Date(Date.now() - OPEN_DAYS * 86400000).toISOString()
  let q = db.from('help_requests').select('id, dentist_id, kind, body, city, area, needed_by, status, created_at')
    .gte('created_at', since).order('created_at', { ascending: false }).limit(60)
  q = viewer.city ? q.or(`dentist_id.eq.${viewer.id},and(status.eq.open,city.eq.${viewer.city})`) : q.eq('dentist_id', viewer.id)
  const [{ data, error }, myOffersRes] = await Promise.all([
    q,
    db.from('help_offers').select('request_id').eq('dentist_id', viewer.id).gte('created_at', since).limit(100),
  ])
  if (error) return { requests: [], enabled: false }
  let rows = (data || []) as any[]
  // Requests I offered on, even in another city.
  const offeredIds = ((myOffersRes.data || []) as any[]).map(o => o.request_id as string).filter(id => !rows.some(r => r.id === id))
  if (offeredIds.length) {
    const { data: more } = await db.from('help_requests').select('id, dentist_id, kind, body, city, area, needed_by, status, created_at').in('id', offeredIds)
    rows = [...rows, ...((more || []) as any[])]
  }
  const blocked = await loadBlockedIds(db, viewer.id)
  rows = rows.filter(r => !blocked.has(r.dentist_id))
  if (!rows.length) return { requests: [], enabled: true }

  const { data: offers } = await db.from('help_offers').select('id, request_id, dentist_id, note, status').in('request_id', rows.map(r => r.id)).limit(2000)
  const offerRows = (offers || []) as any[]
  const ids = Array.from(new Set([...rows.map(r => r.dentist_id), ...offerRows.map(o => o.dentist_id)]))
  const { data: people } = await db.from('dentists').select(PEOPLE).in('id', ids)
  const pmap = new Map<string, any>(((people || []) as any[]).map(p => [p.id, p]))

  const requests = rows.filter(r => pmap.has(r.dentist_id)).map((r): HelpRequestView => {
    const mine = r.dentist_id === viewer.id
    const its = offerRows.filter(o => o.request_id === r.id)
    const myOffer = its.find(o => o.dentist_id === viewer.id) || null
    // The asker's phone shows to a helper only once the asker accepted them.
    const showAskerPhone = !!myOffer && myOffer.status === 'accepted'
    return {
      id: r.id, kind: r.kind, kindLabel: HELP_KINDS.find(k => k.key === r.kind)?.label || 'Help', body: r.body,
      place: cityNameOf(r.city) || 'Your city', area: r.area || null, neededBy: r.needed_by || null,
      createdAt: r.created_at, status: r.status, offers: its.length,
      requester: person(pmap.get(r.dentist_id), showAskerPhone),
      mine, myOffer: myOffer ? { status: myOffer.status } : null,
      offerList: mine ? its.filter(o => pmap.has(o.dentist_id)).map(o => ({ id: o.id, note: o.note || null, status: o.status, by: person(pmap.get(o.dentist_id), o.status === 'accepted') })) : [],
    }
  })
  // Mine first, then open ones newest first.
  requests.sort((a, b) => Number(b.mine) - Number(a.mine) || Number(a.status !== 'open') - Number(b.status !== 'open') || Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return { requests, enabled: true }
}

/** Open requests in a city from the last 3 days, for the home card. */
export async function openHelpNearby(viewer: { id: string; city: string | null }, db: SupabaseClient = adminDb()): Promise<number> {
  if (!viewer.city) return 0
  const { count, error } = await db.from('help_requests').select('id', { count: 'exact', head: true })
    .eq('status', 'open').eq('city', viewer.city).neq('dentist_id', viewer.id)
    .gte('created_at', new Date(Date.now() - 3 * 86400000).toISOString())
  return error ? 0 : count ?? 0
}
