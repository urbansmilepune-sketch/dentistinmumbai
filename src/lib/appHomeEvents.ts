/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// Events and courses on the app's Home (App Home v2, 3 Dec 2026): the next
// few approved ones, paid Featured listings for the dentist's city first,
// then their city, then online, then the rest of India. Each one says who the
// dentist follows is going, and whether the dentist is interested already.
import type { SupabaseClient } from '@supabase/supabase-js'
import { cityNameOf, EVENT_KIND_LABEL } from '@/lib/national'
import { placeLabel } from '@/lib/eventCountries'
import { isFeaturedNow, istToday } from '@/lib/eventFeatured'
import { drName } from '@/lib/dentistName'

export interface AppHomeEvent {
  id: string; title: string; date: string; endDate: string | null; kindLabel: string; isCourse: boolean
  place: string; fee: string | null; featured: boolean; href: string
  interested: boolean; interestedCount: number; followingGoing: string[]
}

export async function loadAppHomeEvents(db: SupabaseClient, viewer: { id: string; city: string | null }, following: string[]): Promise<AppHomeEvent[]> {
  const today = istToday()
  const { data, error } = await db.from('events').select('*').eq('status', 'approved')
    .gte('starts_on', today).order('starts_on').limit(40)
  if (error || !data?.length) return []
  const rows = data as any[]
  const rank = (e: any) => {
    const featured = isFeaturedNow(e, today) && (e.feature_all_india || (viewer.city && (e.feature_cities || []).includes(viewer.city)))
    if (featured) return 0
    if (viewer.city && e.city === viewer.city && !e.is_online) return 1
    if (e.is_online) return 2
    return 3
  }
  const picked = rows.map((e, i) => ({ e, r: rank(e), i })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, 6).map(x => x.e)
  const ids = picked.map(e => e.id)
  const { data: interest } = await db.from('event_interest').select('event_id, dentist_id, dentists(name)').in('event_id', ids).limit(2000)
  const follow = new Set(following)
  const byEvent = new Map<string, { count: number; mine: boolean; names: string[] }>()
  for (const r of (interest || []) as any[]) {
    const cur = byEvent.get(r.event_id) || { count: 0, mine: false, names: [] }
    cur.count++
    if (r.dentist_id === viewer.id) cur.mine = true
    else if (follow.has(r.dentist_id) && cur.names.length < 3) cur.names.push(drName(r.dentists?.name))
    byEvent.set(r.event_id, cur)
  }
  return picked.map(e => {
    const i = byEvent.get(e.id) || { count: 0, mine: false, names: [] }
    return {
      id: e.id, title: e.title, date: e.starts_on, endDate: e.ends_on || null,
      kindLabel: EVENT_KIND_LABEL[e.kind] || 'Event', isCourse: e.kind === 'course',
      place: placeLabel(e, cityNameOf), fee: e.fee_text || null,
      featured: rank(e) === 0, href: `/events#ev-${e.id}`,
      interested: i.mine, interestedCount: i.count, followingGoing: i.names,
    }
  })
}
