// Seniors (6 Dec 2026, features dentists will love, round 2).
//
// Respected senior dentists the team personally invites to share about one
// case a month. Admin > Seniors marks them (table network_seniors); their
// recent cases show in a "From Our Seniors" card on home and on /seniors,
// and they are the natural hosts for Case Night. Inviting them is a human
// job: this only gives them a place to shine and the team a nudge list.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { casePath } from '@/lib/caseSlug'
import { drName } from '@/lib/dentistName'
import { cityNameOf } from '@/lib/national'
import { getSpecialty } from '@/lib/dentalSpecialties'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Senior {
  id: string; name: string; slug: string; photo: string | null
  /** "Prosthodontist, 30 years · Pune": the team's line, else qualifications and city. */
  line: string
  phone: string | null
  addedAt: string
  casesThisMonth: number
  lastCaseAt: string | null
}

export interface SeniorCase {
  id: string; href: string; title: string; at: string
  specialty: string | null
  replies: number; likes: number
  senior: { name: string; slug: string; photo: string | null; line: string }
}

const DAY = 86400000

function monthStartIST(now = Date.now()): string {
  const ist = new Date(now + 5.5 * 3600000)
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600000).toISOString()
}

/** Active seniors with this month's case count. enabled=false until the SQL runs. */
export async function loadSeniors(db: SupabaseClient = adminDb(), opts: { withCounts?: boolean } = {}): Promise<{ enabled: boolean; seniors: Senior[] }> {
  const { data, error } = await db.from('network_seniors')
    .select('dentist_id, line, created_at, dentists:dentist_id(id, name, slug, profile_photo, qualifications, city, phone, whatsapp, is_active)')
    .eq('active', true).order('created_at', { ascending: true }).limit(200)
  if (error) return { enabled: false, seniors: [] }
  const rows = ((data || []) as any[]).filter(r => r.dentists?.is_active !== false && r.dentists?.slug)
  const seniors: Senior[] = rows.map(r => ({
    id: r.dentist_id, name: drName(r.dentists.name), slug: r.dentists.slug, photo: r.dentists.profile_photo || null,
    line: r.line || [r.dentists.qualifications, cityNameOf(r.dentists.city)].filter(Boolean).join(' · '),
    phone: r.dentists.whatsapp || r.dentists.phone || null,
    addedAt: r.created_at, casesThisMonth: 0, lastCaseAt: null,
  }))
  if (opts.withCounts && seniors.length) {
    const { data: cases } = await db.from('cases').select('dentist_id, created_at')
      .in('dentist_id', seniors.map(s => s.id)).in('status', ['approved', 'pending'])
      .order('created_at', { ascending: false }).limit(1000)
    const start = Date.parse(monthStartIST())
    for (const c of (cases || []) as any[]) {
      const s = seniors.find(x => x.id === c.dentist_id)
      if (!s) continue
      if (!s.lastCaseAt) s.lastCaseAt = c.created_at
      if (Date.parse(c.created_at) >= start) s.casesThisMonth++
    }
  }
  return { enabled: true, seniors }
}

export async function seniorIds(db: SupabaseClient = adminDb()): Promise<Set<string>> {
  const { data, error } = await db.from('network_seniors').select('dentist_id').eq('active', true).limit(500)
  return new Set(error ? [] : ((data || []) as any[]).map(r => r.dentist_id as string))
}

export async function isSenior(dentistId: string, db: SupabaseClient = adminDb()): Promise<boolean> {
  const { data, error } = await db.from('network_seniors').select('dentist_id').eq('dentist_id', dentistId).eq('active', true).maybeSingle()
  return !error && !!data
}

/** Newest approved cases by seniors (last `days` days), excluding the viewer's own. */
export async function loadSeniorCases(opts: { limit?: number; days?: number; excludeId?: string } = {}, db: SupabaseClient = adminDb()): Promise<SeniorCase[]> {
  const { seniors, enabled } = await loadSeniors(db)
  if (!enabled || !seniors.length) return []
  const byId = new Map(seniors.map(s => [s.id, s]))
  const ids = seniors.map(s => s.id).filter(id => id !== opts.excludeId)
  if (!ids.length) return []
  const { data } = await db.from('cases')
    .select('id, title, specialty, created_at, comment_count, like_count, dentist_id, dentists!dentist_id(city)')
    .in('dentist_id', ids).eq('status', 'approved')
    .gte('created_at', new Date(Date.now() - (opts.days ?? 60) * DAY).toISOString())
    .order('created_at', { ascending: false }).limit(opts.limit ?? 3)
  return ((data || []) as any[]).map(c => {
    const s = byId.get(c.dentist_id)!
    return {
      id: c.id, href: casePath({ id: c.id, title: c.title, city: c.dentists?.city }), title: c.title, at: c.created_at,
      specialty: getSpecialty(c.specialty)?.label ?? null, replies: c.comment_count || 0, likes: c.like_count || 0,
      senior: { name: s.name, slug: s.slug, photo: s.photo, line: s.line },
    }
  })
}
