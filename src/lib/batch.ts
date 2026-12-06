// Batchmates and teachers (6 Dec 2026, features dentists will love, round 2).
//
// "These are my people": a dentist adds their dental college and BDS
// passing-out year (the dentists.college and dentists.graduation_year
// columns students already use), and /batch shows everyone from the same
// college and year, then the same college in other years. College is free
// text, so names are matched loosely (case, dots, "&", "Govt.", "Dental
// College and Hospital" etc.), and the box suggests names others typed.
//
// Teachers: "This dentist trained me" (table dentist_teachers). A teacher on
// DentistIn gets an alert and a "Trained" list on their profile; a teacher
// who isn't here yet is saved by name and can be invited.

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { personName } from '@/lib/student'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface BatchPerson { id: string; name: string; slug: string; photo: string | null; line: string; year: number | null; student: boolean }
export interface TeacherTag { id: string; teacher: { id: string; name: string; slug: string; photo: string | null } | null; teacherName: string | null; note: string | null; at: string }
export interface StudentTag { id: string; student: { id: string; name: string; slug: string; photo: string | null }; note: string | null; at: string }

const STOP = new Set(['the', 'of', 'and', 'dental', 'college', 'hospital', 'institute', 'sciences', 'science', 'research', 'centre', 'center', 'and', 'dr', 'shri', 'sri', 'smt'])

/** Loose key for matching college names typed differently. */
export function collegeKey(name: string | null | undefined): string {
  const s = String(name || '').toLowerCase()
    .replace(/&/g, ' and ').replace(/\bgovt\b\.?/g, 'government').replace(/\bgdc\b/g, 'government')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const words = s.split(' ').filter(w => w && !STOP.has(w))
  return words.join(' ') || s
}

export function cleanCollege(s: unknown): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
}

export function validYear(y: unknown): number | null {
  const n = Number(y)
  const max = new Date().getFullYear() + 6
  return Number.isInteger(n) && n >= 1960 && n <= max ? n : null
}

function toPerson(d: any): BatchPerson {
  const student = d.account_type === 'student'
  return {
    id: d.id, name: student ? personName(d.name, d) : drName(d.name), slug: d.slug, photo: d.profile_photo || null,
    line: [student ? 'Student' : d.qualifications, cityNameOf(d.city)].filter(Boolean).join(' · '),
    year: d.graduation_year ?? null, student,
  }
}

/** Everyone from my college: same year first, then other years nearest to mine. */
export async function loadBatch(me: { id: string; college: string | null; year: number | null }, db: SupabaseClient = adminDb()): Promise<{ batchmates: BatchPerson[]; collegeMates: BatchPerson[] }> {
  const key = collegeKey(me.college)
  if (!key) return { batchmates: [], collegeMates: [] }
  // Narrow by the longest word in the key, then match the whole key in code.
  const word = key.split(' ').sort((a, b) => b.length - a.length)[0]
  const { data } = await db.from('dentists')
    .select('id, name, slug, profile_photo, qualifications, city, college, graduation_year, account_type, student_course, student_branch, is_active')
    .ilike('college', `%${word}%`).neq('id', me.id).limit(500)
  const rows = ((data || []) as any[]).filter(d => d.is_active !== false && d.slug && collegeKey(d.college) === key)
  const batchmates = rows.filter(d => me.year && d.graduation_year === me.year).map(toPerson)
  const collegeMates = rows.filter(d => !(me.year && d.graduation_year === me.year)).map(toPerson)
    .sort((a, b) => Math.abs((a.year ?? 9999) - (me.year ?? 0)) - Math.abs((b.year ?? 9999) - (me.year ?? 0)))
  return { batchmates, collegeMates: collegeMates.slice(0, 40) }
}

/** College names others typed, most common first, for the suggestion list. */
export async function collegeSuggestions(db: SupabaseClient = adminDb()): Promise<string[]> {
  const { data } = await db.from('dentists').select('college').not('college', 'is', null).limit(3000)
  const count = new Map<string, { name: string; n: number }>()
  for (const r of (data || []) as any[]) {
    const name = cleanCollege(r.college)
    if (name.length < 4) continue
    const k = collegeKey(name)
    const cur = count.get(k)
    if (cur) cur.n++
    else count.set(k, { name, n: 1 })
  }
  return Array.from(count.values()).sort((a, b) => b.n - a.n).slice(0, 300).map(x => x.name)
}

/** Teachers I tagged, and dentists who say I trained them. enabled=false until the SQL runs. */
export async function loadTeacherTags(dentistId: string, db: SupabaseClient = adminDb()): Promise<{ enabled: boolean; myTeachers: TeacherTag[]; trained: StudentTag[] }> {
  const [mine, theirs] = await Promise.all([
    db.from('dentist_teachers').select('id, teacher_name, note, created_at, teacher:teacher_id(id, name, slug, profile_photo, is_active)')
      .eq('student_id', dentistId).order('created_at', { ascending: true }).limit(20),
    db.from('dentist_teachers').select('id, note, created_at, student:student_id(id, name, slug, profile_photo, account_type, is_active)')
      .eq('teacher_id', dentistId).order('created_at', { ascending: false }).limit(100),
  ])
  if (mine.error) return { enabled: false, myTeachers: [], trained: [] }
  const myTeachers: TeacherTag[] = ((mine.data || []) as any[]).filter(r => !r.teacher || r.teacher.is_active !== false).map(r => ({
    id: r.id, note: r.note, at: r.created_at, teacherName: r.teacher_name,
    teacher: r.teacher ? { id: r.teacher.id, name: drName(r.teacher.name), slug: r.teacher.slug, photo: r.teacher.profile_photo || null } : null,
  }))
  const trained: StudentTag[] = ((theirs.data || []) as any[]).filter(r => r.student && r.student.is_active !== false).map(r => ({
    id: r.id, note: r.note, at: r.created_at,
    student: { id: r.student.id, name: r.student.account_type === 'student' ? personName(r.student.name, r.student) : drName(r.student.name), slug: r.student.slug, photo: r.student.profile_photo || null },
  }))
  return { enabled: true, myTeachers, trained }
}

/** Dentists whose name matches, for "Tag a teacher". */
export async function searchTeachers(q: string, excludeId: string, db: SupabaseClient = adminDb()): Promise<BatchPerson[]> {
  const term = q.replace(/^dr\.?\s+/i, '').replace(/[%_,()]/g, ' ').trim()
  if (term.length < 2) return []
  const { data } = await db.from('dentists')
    .select('id, name, slug, profile_photo, qualifications, city, college, graduation_year, account_type, is_active')
    .ilike('name', `%${term}%`).neq('id', excludeId).neq('account_type', 'student').eq('is_active', true).limit(8)
  return ((data || []) as any[]).filter(d => d.slug).map(toPerson)
}
