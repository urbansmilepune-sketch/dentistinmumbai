/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// Dentist recommendations, step 1 (3 Dec 2026, mockup approved by Ashish:
// /mnt/project-files/recommendations/mockup.html).
//
// A registration-checked dentist recommends a course, an event or a visiting
// consultant they have used, in one real reason (20-200 characters), and
// says whether they have any connection to it. Rules from the approved plan:
//   - only dentists with verified_at (Admin > Verify) can recommend
//   - one per dentist per item; they can change or withdraw it
//   - a connection (samples, speaker, paid) shows next to the name; 'paid'
//     ones show but are never counted in "Recommended by N"
//   - companies and organisers can never buy, edit, hide or reorder these
//   - ads never show dentist names (no ads in step 1)
//   - consultant recommendations never earn money (fee-splitting)
//
// Table: supabase/migrations/20261203170000_recommendations.sql (run by
// hand). Until it runs every read returns nothing and the Recommend
// buttons stay hidden.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { loadVerifyInfo } from '@/lib/verification'
import type { RecommendGate } from '@/components/national/recommend/blockReason'

export type ItemType = 'event' | 'consultant' | 'product'
export type Connection = 'none' | 'samples' | 'speaker' | 'paid'

export const USED_HOW: Record<ItemType, Array<{ key: string; label: string }>> = {
  event: [
    { key: 'attended', label: 'I attended this' },
    { key: 'attended_earlier', label: 'I attended an earlier batch or edition' },
  ],
  consultant: [
    { key: 'worked_with', label: 'They treated patients at my clinic' },
    { key: 'sent_patients', label: 'I sent patients to them' },
  ],
  // Products (step 2): at least 3 months of use before recommending.
  product: [
    { key: 'used_6m', label: 'Over 6 Months' },
    { key: 'used_under_6m', label: '3 to 6 months' },
  ],
}

export const CONNECTIONS: Array<{ key: Connection; label: string; shown: string }> = [
  { key: 'none', label: 'None', shown: 'No connection' },
  { key: 'samples', label: 'Free Seat, Samples or Discount', shown: 'Got a discount or free seat' },
  { key: 'speaker', label: 'I teach, speak or work with them', shown: 'Teaches or works with them' },
  { key: 'paid', label: 'They pay me', shown: 'Paid by them' },
]

export const REASON_MIN = 20
export const REASON_MAX = 200

/** Short line under a recommender's name, e.g. "Attended this · No connection". */
export function detailLine(r: { used_how: string; connection: string }): string {
  const used = r.used_how === 'attended' ? 'Attended'
    : r.used_how === 'attended_earlier' ? 'Attended an earlier batch'
    : r.used_how === 'worked_with' ? 'Worked together at their clinic'
    : r.used_how === 'sent_patients' ? 'Sent patients to them'
    : r.used_how === 'used_6m' ? 'Used over 6 months'
    : r.used_how === 'used_under_6m' ? 'Used 3 to 6 months'
    : ''
  const conn = CONNECTIONS.find(c => c.key === r.connection)?.shown || 'No connection'
  return [used, conn].filter(Boolean).join(' · ')
}

export function cleanReason(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, REASON_MAX)
}

export interface Recommender { id: string; name: string; slug: string; photo: string | null; city: string | null }

export interface Rec {
  id: string
  itemType: ItemType
  itemId: string
  usedHow: string
  reason: string
  connection: Connection
  createdAt: string
  by: Recommender
}

export interface ItemSummary {
  /** Counted recommendations (paid ones left out). */
  count: number
  /** Up to 3 people, people the viewer follows first. */
  faces: Recommender[]
  /** How many of the counted ones the viewer follows. */
  followed: number
  /** The newest counted reason, shown on list cards. */
  top: Rec | null
  /** The viewer's own recommendation, if any. */
  mine: Rec | null
}

const SELECT = 'id, item_type, item_id, used_how, reason, connection, created_at, dentist_id, dentists!dentist_id(id, name, slug, city, profile_photo)'

function toRec(r: any): Rec {
  const d = r.dentists || {}
  return {
    id: r.id, itemType: r.item_type, itemId: r.item_id, usedHow: r.used_how, reason: r.reason,
    connection: r.connection, createdAt: r.created_at,
    by: { id: d.id || r.dentist_id, name: drName(d.name), slug: d.slug || '', photo: d.profile_photo || null, city: d.city || null },
  }
}

/** Is the table there? (The SQL is run by hand.) */
export async function recommendationsReady(db: SupabaseClient = adminDb()): Promise<boolean> {
  const { error } = await db.from('recommendations').select('id', { head: true, count: 'exact' }).limit(1)
  return !error
}

/** Only registration-checked dentists can recommend. */
export async function canRecommend(dentistId: string, db: SupabaseClient = adminDb()): Promise<boolean> {
  const v = await loadVerifyInfo(dentistId, db)
  return v.state === 'verified'
}

/**
 * Can this viewer recommend, and if not, what exactly is stopping them
 * (3 Dec 2026, Ashish: "tell them what is stopping them"). The button shows
 * the reason and the next step instead of a silent link.
 */
export async function recommendGate(viewerId: string | null | undefined, db: SupabaseClient = adminDb()): Promise<RecommendGate> {
  if (!viewerId) return { access: 'signin' }
  const v = await loadVerifyInfo(viewerId, db)
  if (v.student) return { access: 'student' }
  if (v.state === 'verified') return { access: 'yes' }
  if (v.note) return { access: 'rejected', note: v.note, regNumber: v.regNumber }
  if (v.regNumber) return { access: 'pending', regNumber: v.regNumber }
  return { access: 'no_number' }
}

/** All live recommendations for some items, newest first. Empty if the SQL has not run. */
export async function loadRecsFor(itemType: ItemType, itemIds: string[], db: SupabaseClient = adminDb()): Promise<Rec[]> {
  if (!itemIds.length) return []
  const { data, error } = await db.from('recommendations').select(SELECT)
    .eq('item_type', itemType).in('item_id', itemIds).eq('status', 'live')
    .order('created_at', { ascending: false }).limit(1000)
  if (error) return []
  return (data || []).map(toRec)
}

/** One summary per item for list cards and page headers. */
export function summarise(recs: Rec[], viewerId: string | null, followingIds: Set<string>): ItemSummary {
  const counted = recs.filter(r => r.connection !== 'paid')
  const sorted = [...counted].sort((a, b) => Number(followingIds.has(b.by.id)) - Number(followingIds.has(a.by.id)))
  return {
    count: counted.length,
    faces: sorted.slice(0, 3).map(r => r.by),
    followed: counted.filter(r => followingIds.has(r.by.id)).length,
    top: sorted.find(r => r.by.id !== viewerId) || sorted[0] || null,
    mine: viewerId ? recs.find(r => r.by.id === viewerId) || null : null,
  }
}

export function groupByItem(recs: Rec[]): Map<string, Rec[]> {
  const m = new Map<string, Rec[]>()
  for (const r of recs) m.set(r.itemId, [...(m.get(r.itemId) || []), r])
  return m
}

export async function followingSet(viewerId: string | null, db: SupabaseClient = adminDb()): Promise<Set<string>> {
  if (!viewerId) return new Set()
  const { data } = await db.from('dentist_follows').select('following_id').eq('follower_id', viewerId)
  return new Set(((data || []) as Array<{ following_id: string }>).map(f => f.following_id))
}

export type ItemKind = 'course' | 'event' | 'consultant' | 'product'
export interface GivenRec extends Rec { item: { title: string; sub: string; href: string; kind: ItemKind } | null }

/** What a dentist recommends, with the item's name for display. */
export async function loadRecsBy(dentistId: string, db: SupabaseClient = adminDb()): Promise<GivenRec[]> {
  const { data, error } = await db.from('recommendations').select(SELECT)
    .eq('dentist_id', dentistId).eq('status', 'live').order('created_at', { ascending: false }).limit(50)
  if (error || !data?.length) return []
  return attachItems((data || []).map(toRec), db)
}

/** Newest recommendations across India, for the home feed. */
export async function loadRecentRecs(limit = 20, db: SupabaseClient = adminDb()): Promise<GivenRec[]> {
  const { data, error } = await db.from('recommendations').select(SELECT)
    .eq('status', 'live').order('created_at', { ascending: false }).limit(limit)
  if (error || !data?.length) return []
  return (await attachItems((data || []).map(toRec), db)).filter(r => r.item)
}

async function attachItems(recs: Rec[], db: SupabaseClient): Promise<GivenRec[]> {
  const eventIds = recs.filter(r => r.itemType === 'event').map(r => r.itemId)
  const consultantIds = recs.filter(r => r.itemType === 'consultant').map(r => r.itemId)
  const productIds = recs.filter(r => r.itemType === 'product').map(r => r.itemId)
  const [evRes, consRes, prodRes] = await Promise.all([
    eventIds.length ? db.from('events').select('id, title, kind, status, organiser').in('id', eventIds) : Promise.resolve({ data: [] as any[] }),
    consultantIds.length ? db.from('dentists').select('id, name, slug, specialization').in('id', consultantIds) : Promise.resolve({ data: [] as any[] }),
    productIds.length ? db.from('products').select('id, name, brand, category, status').in('id', productIds) : Promise.resolve({ data: [] as any[] }),
  ])
  const products = new Map<string, any>(((prodRes.data || []) as any[]).map(p => [p.id, p]))
  const events = new Map<string, any>(((evRes.data || []) as any[]).map(e => [e.id, e]))
  const people = new Map<string, any>(((consRes.data || []) as any[]).map(d => [d.id, d]))
  return recs.map(r => {
    if (r.itemType === 'event') {
      const e = events.get(r.itemId)
      if (!e || e.status !== 'approved') return { ...r, item: null }
      const course = e.kind === 'course'
      return { ...r, item: { kind: course ? 'course' : 'event', title: e.title, sub: [course ? 'Course' : 'Event', e.organiser ? `by ${e.organiser}` : ''].filter(Boolean).join(' '), href: `/events?${course ? 'k=course&' : ''}e=${e.id}#ev-${e.id}` } }
    }
    if (r.itemType === 'product') {
      const p = products.get(r.itemId)
      if (!p || p.status !== 'live') return { ...r, item: null }
      return { ...r, item: { kind: 'product', title: p.name, sub: ['Product', p.brand ? `by ${p.brand}` : ''].filter(Boolean).join(' '), href: `/products/${p.id}` } }
    }
    const d = people.get(r.itemId)
    if (!d) return { ...r, item: null }
    return { ...r, item: { kind: 'consultant', title: drName(d.name), sub: ['Visiting consultant', d.specialization].filter(Boolean).join(' · '), href: `/professional/${d.slug}` } }
  })
}

