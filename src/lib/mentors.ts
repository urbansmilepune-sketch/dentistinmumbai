// A senior to ask (6 Dec 2026, features dentists will love, batch 3).
//
// Registration-checked practising dentists can switch on "Mentor" with the
// topics they're happy to help with. Students and young dentists send a
// short request; once the mentor accepts, both see each other under My
// Mentors and can message. Mentors get a "Mentor" title on their profile.
// Tables: mentor_profiles, mentorships (SQL dentists-love/3).

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { shownPhoto } from '@/lib/networkPrivacy'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { isStudent, studentLine } from '@/lib/student'
import { expertHeadline } from '@/lib/expertProfile'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface MentorCard {
  id: string; slug: string; name: string; photo: string | null; line: string; city: string | null
  topics: string[]; topicLabels: string[]; note: string | null; years: number | null
  mentees: number; full: boolean
}

export interface MyMentorship {
  id: string; status: 'pending' | 'active' | 'declined' | 'ended'; topic: string | null; intro: string; createdAt: string
  other: { id: string; slug: string; name: string; photo: string | null; line: string }
  iAmMentor: boolean
}

/** Can this dentist be a mentor? Registration checked, not a student. */
export function canMentor(d: { verified_at?: string | null; is_verified?: boolean | null; account_type?: string | null } | null | undefined): boolean {
  return !!d && d.account_type !== 'student' && !!(d.verified_at || d.is_verified)
}

function personLine(d: any): string {
  return isStudent(d) ? studentLine(d) : [expertHeadline(d, []), cityNameOf(d.city)].filter(Boolean).join(' · ')
}

const PERSON = 'id, name, slug, city, profile_photo, network_privacy, is_active, top_skills, specialties, account_type, student_course, student_branch, college, study_year, experience_years, verified_at, is_verified'

export async function loadMentors(opts: { topic?: string | null; city?: string | null; excludeId?: string | null }, db: SupabaseClient = adminDb()): Promise<{ mentors: MentorCard[]; enabled: boolean }> {
  let q = db.from('mentor_profiles').select('dentist_id, topics, note, max_mentees, open').eq('open', true).limit(300)
  if (opts.topic) q = q.contains('topics', [opts.topic])
  const { data, error } = await q
  if (error) return { mentors: [], enabled: false }
  const rows = (data || []) as any[]
  if (!rows.length) return { mentors: [], enabled: true }
  const ids = rows.map(r => r.dentist_id as string)
  const [{ data: people }, { data: active }] = await Promise.all([
    db.from('dentists').select(PERSON).in('id', ids),
    db.from('mentorships').select('mentor_id').in('mentor_id', ids).eq('status', 'active').limit(2000),
  ])
  const pmap = new Map<string, any>(((people || []) as any[]).map(p => [p.id, p]))
  const count = new Map<string, number>()
  for (const a of (active || []) as any[]) count.set(a.mentor_id, (count.get(a.mentor_id) || 0) + 1)
  const mentors = rows
    .map(r => ({ r, d: pmap.get(r.dentist_id) }))
    .filter(({ d }) => d && d.is_active !== false && d.slug && canMentor(d) && d.id !== opts.excludeId)
    .map(({ r, d }): MentorCard => {
      const topics: string[] = Array.isArray(r.topics) ? r.topics : []
      const mentees = count.get(d.id) || 0
      return {
        id: d.id, slug: d.slug, name: drName(d.name), photo: shownPhoto(d), line: personLine(d), city: d.city || null,
        topics, topicLabels: topics.map(t => getSpecialty(t)?.label || t), note: r.note || null,
        years: typeof d.experience_years === 'number' && d.experience_years > 0 ? d.experience_years : null,
        mentees, full: mentees >= (r.max_mentees || 5),
      }
    })
  // Same city first, then open places, then experience.
  mentors.sort((a, b) => Number(b.city === opts.city && !!opts.city) - Number(a.city === opts.city && !!opts.city)
    || Number(a.full) - Number(b.full) || (b.years || 0) - (a.years || 0))
  return { mentors, enabled: true }
}

export async function loadMyMentorships(dentistId: string, db: SupabaseClient = adminDb()): Promise<MyMentorship[]> {
  const { data, error } = await db.from('mentorships').select('id, mentor_id, mentee_id, topic, intro, status, created_at')
    .or(`mentor_id.eq.${dentistId},mentee_id.eq.${dentistId}`).neq('status', 'ended').order('created_at', { ascending: false }).limit(100)
  if (error || !data?.length) return []
  const otherIds = Array.from(new Set((data as any[]).map(m => (m.mentor_id === dentistId ? m.mentee_id : m.mentor_id))))
  const { data: people } = await db.from('dentists').select(PERSON).in('id', otherIds)
  const pmap = new Map<string, any>(((people || []) as any[]).map(p => [p.id, p]))
  return (data as any[]).filter(m => pmap.has(m.mentor_id === dentistId ? m.mentee_id : m.mentor_id)).map(m => {
    const iAmMentor = m.mentor_id === dentistId
    const o = pmap.get(iAmMentor ? m.mentee_id : m.mentor_id)
    return {
      id: m.id, status: m.status, topic: m.topic ? (getSpecialty(m.topic)?.label || m.topic) : null, intro: m.intro, createdAt: m.created_at,
      other: { id: o.id, slug: o.slug, name: drName(o.name), photo: shownPhoto(o), line: personLine(o) }, iAmMentor,
    }
  })
}

/** For profiles: is this dentist an open mentor, and how many they mentor. */
export async function mentorBadge(dentistId: string, db: SupabaseClient = adminDb()): Promise<{ mentor: boolean; mentees: number }> {
  const { data, error } = await db.from('mentor_profiles').select('open').eq('dentist_id', dentistId).maybeSingle()
  if (error || !data) return { mentor: false, mentees: 0 }
  const { count } = await db.from('mentorships').select('id', { count: 'exact', head: true }).eq('mentor_id', dentistId).eq('status', 'active')
  return { mentor: true, mentees: count ?? 0 }
}
