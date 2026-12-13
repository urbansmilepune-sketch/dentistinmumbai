/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// College list + college ID check for students (12 Dec 2026, approved by
// Ashish: "Make college ID also in our build and let them add it").
//
//   - colleges: one row per dental college. A student still types the
//     college name; we match it to a row by a loose key (collegeKey: case,
//     dots, "dental", "college", "GDC" = "Government"…) or add a new row, so
//     nobody is blocked by a missing college. Search suggestions help them
//     pick an existing one.
//   - College ID card: the student uploads a photo; it is stored as a
//     private (authenticated) Cloudinary asset, seen only by Admin through
//     /api/admin/student-ids/image. Admin approves (sets
//     dentists.student_verified_at, confirms the college, can merge a
//     duplicate college into the right one) or sends it back with a reason.
//   - dentists.student_verified_at is THE verified-student flag. Ask
//     Anonymously, the Daily MDS Question college ranking and student
//     contests read only that column.
//
// Needs supabase/migrations/20261212190000_student_verification.sql. Before
// it runs, every read here fails soft (no college ids, nobody verified).

import type { SupabaseClient } from '@supabase/supabase-js'
import { v2 as cloudinary } from 'cloudinary'
import { adminDb, isMissingColumnError } from '@/lib/national'
import { collegeKey, cleanCollege } from '@/lib/batch'
import { notifyNetwork } from '@/lib/push'

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})

export interface College { id: string; name: string; city: string | null; status: 'new' | 'confirmed' | 'merged'; students?: number }

// ── Colleges ─────────────────────────────────────────────────────────

/** Suggestions while typing (confirmed first). Empty before the SQL runs. */
export async function searchColleges(q: string, db: SupabaseClient = adminDb()): Promise<College[]> {
  const t = cleanCollege(q).replace(/[%_,()]/g, ' ').trim()
  if (t.length < 2) return []
  const words = t.split(' ').filter(w => w.length >= 2).slice(0, 4)
  let query = db.from('colleges').select('id, name, city, status').neq('status', 'merged').limit(30)
  for (const w of words) query = query.ilike('name', `%${w}%`)
  const { data, error } = await query
  if (error) return []
  return ((data || []) as College[])
    .sort((a, b) => (a.status === 'confirmed' ? 0 : 1) - (b.status === 'confirmed' ? 0 : 1) || a.name.localeCompare(b.name))
    .slice(0, 10)
}

/** The college row for a typed name: an existing match (following merges) or a new row. */
export async function resolveCollege(name: string, addedBy: string | null, db: SupabaseClient = adminDb()): Promise<string | null> {
  const clean = cleanCollege(name)
  const key = collegeKey(clean)
  if (clean.length < 3 || !key) return null
  const find = async () => {
    const { data, error } = await db.from('colleges').select('id, status, merged_into').eq('key', key).maybeSingle()
    if (error) return { missing: isMissingColumnError(error), id: null as string | null }
    if (!data) return { missing: false, id: null }
    return { missing: false, id: await followMerge(db, data as any) }
  }
  const first = await find()
  if (first.missing) return null
  if (first.id) return first.id
  const { data: made, error } = await db.from('colleges').insert({ name: clean, key, added_by: addedBy }).select('id').single()
  if (!error && made) return (made as any).id
  // Someone added the same college at the same moment.
  return (await find()).id
}

async function followMerge(db: SupabaseClient, row: { id: string; status: string; merged_into: string | null }): Promise<string> {
  let cur = row
  for (let i = 0; i < 5 && cur.status === 'merged' && cur.merged_into; i++) {
    const { data } = await db.from('colleges').select('id, status, merged_into').eq('id', cur.merged_into).maybeSingle()
    if (!data) break
    cur = data as any
  }
  return cur.id
}

/** Fills dentists.college_id from the typed college if it is missing. Best effort. */
export async function ensureCollegeId(dentistId: string, db: SupabaseClient = adminDb()): Promise<string | null> {
  const { data, error } = await db.from('dentists').select('college, college_id').eq('id', dentistId).maybeSingle()
  if (error || !data) return null
  const d = data as { college: string | null; college_id: string | null }
  if (d.college_id) return d.college_id
  if (!d.college) return null
  const id = await resolveCollege(d.college, dentistId, db)
  if (id) await db.from('dentists').update({ college_id: id }).eq('id', dentistId)
  return id
}

/** Saves a newly typed college name and its match (used by sign-up and profile edit). */
export async function setCollege(dentistId: string, name: string, db: SupabaseClient = adminDb()): Promise<void> {
  const id = await resolveCollege(name, dentistId, db)
  if (id) await db.from('dentists').update({ college_id: id }).eq('id', dentistId)
}

// ── The student's college ID ─────────────────────────────────────────

export type StudentIdStatus = 'none' | 'pending' | 'approved' | 'rejected'
export interface StudentIdInfo {
  ready: boolean
  student: boolean
  status: StudentIdStatus
  verified: boolean
  note: string
  college: string
  submittedAt: string | null
}

export function studentIdPublicId(dentistId: string): string {
  return `dentistin/student-ids/${dentistId}/card`
}

export async function loadStudentIdInfo(dentistId: string, db: SupabaseClient = adminDb()): Promise<StudentIdInfo> {
  const { data, error } = await db.from('dentists')
    .select('account_type, college, student_id_status, student_id_submitted_at, student_verified_at, student_id_note')
    .eq('id', dentistId).maybeSingle()
  if (error || !data) {
    const basic = await db.from('dentists').select('account_type, college').eq('id', dentistId).maybeSingle()
    const b = (basic.data || {}) as any
    return { ready: false, student: b.account_type === 'student', status: 'none', verified: false, note: '', college: b.college || '', submittedAt: null }
  }
  const d = data as any
  return {
    ready: true,
    student: d.account_type === 'student',
    status: (d.student_id_status || 'none') as StudentIdStatus,
    verified: !!d.student_verified_at,
    note: d.student_id_status === 'rejected' ? String(d.student_id_note || '') : '',
    college: d.college || '',
    submittedAt: d.student_id_submitted_at || null,
  }
}

/** Is this dentists row a student whose college ID we approved? */
export function isVerifiedStudent(d: { account_type?: string | null; student_verified_at?: string | null } | null | undefined): boolean {
  return !!d && d.account_type === 'student' && !!d.student_verified_at
}

const MAX_SIZE = 6 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']

/** Stores the card privately and puts the student in the Admin queue. */
export async function submitStudentId(dentistId: string, file: File, collegeName: string | null, db: SupabaseClient = adminDb()): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const info = await loadStudentIdInfo(dentistId, db)
  if (!info.student) return { ok: false, error: 'The college ID check is for students.', status: 403 }
  if (!info.ready) return { ok: false, error: 'College ID upload opens soon.', status: 503 }
  if (info.verified) return { ok: false, error: 'Your college ID is already approved.', status: 400 }
  if (!file || typeof file.arrayBuffer !== 'function') return { ok: false, error: 'Add a photo of your college ID card.', status: 400 }
  if (file.type && !TYPES.includes(file.type)) return { ok: false, error: 'Please upload a photo (JPG or PNG).', status: 400 }
  if (file.size > MAX_SIZE) return { ok: false, error: 'That photo is too large. Please use one under 6 MB.', status: 400 }
  try {
    const ab = await file.arrayBuffer()
    const dataUri = `data:${file.type || 'image/jpeg'};base64,${Buffer.from(ab).toString('base64')}`
    await cloudinary.uploader.upload(dataUri, {
      public_id: studentIdPublicId(dentistId),
      type: 'authenticated', resource_type: 'image', overwrite: true, invalidate: true,
      transformation: [{ width: 1600, height: 1600, crop: 'limit' }], format: 'jpg',
    })
  } catch (err: any) {
    console.error('[colleges] id upload failed', err?.message)
    return { ok: false, error: 'Could not upload the photo. Please try again.', status: 500 }
  }
  const college = cleanCollege(collegeName || '')
  const patch: Record<string, unknown> = {
    student_id_status: 'pending', student_id_submitted_at: new Date().toISOString(), student_id_note: null,
  }
  if (college.length >= 3) { patch.college = college; patch.college_id = await resolveCollege(college, dentistId, db) }
  const { error } = await db.from('dentists').update(patch).eq('id', dentistId)
  if (error) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
  if (college.length < 3) await ensureCollegeId(dentistId, db)
  return { ok: true }
}

/** Admin only: the card image bytes (fetched with a signed URL, never handed out). */
export async function fetchStudentIdImage(dentistId: string): Promise<ArrayBuffer | null> {
  try {
    const url = cloudinary.url(studentIdPublicId(dentistId), { type: 'authenticated', sign_url: true, secure: true, resource_type: 'image', format: 'jpg' })
    const res = await fetch(url, { cache: 'no-store' })
    return res.ok ? await res.arrayBuffer() : null
  } catch {
    return null
  }
}

// ── Admin queue ──────────────────────────────────────────────────────

export interface StudentIdRow {
  id: string; name: string; slug: string; email: string | null; phone: string | null
  course: string | null; year: number | null; gradYear: number | null
  college: string; collegeId: string | null; collegeName: string | null; collegeStatus: string | null
  status: StudentIdStatus; submittedAt: string | null; verifiedAt: string | null; note: string | null
}

export async function adminStudentIds(db: SupabaseClient, view: 'pending' | 'approved' | 'rejected'): Promise<{ ready: boolean; rows: StudentIdRow[]; counts: Record<string, number> }> {
  const cols = 'id, name, slug, email, phone, student_course, study_year, graduation_year, college, college_id, student_id_status, student_id_submitted_at, student_verified_at, student_id_note'
  const { data, error } = await db.from('dentists').select(cols).eq('account_type', 'student').eq('student_id_status', view)
    .order('student_id_submitted_at', { ascending: view === 'pending', nullsFirst: false }).limit(300)
  if (error) return { ready: !isMissingColumnError(error), rows: [], counts: {} }
  const list = (data || []) as any[]
  const ids = Array.from(new Set(list.map(d => d.college_id).filter(Boolean)))
  const { data: cs } = ids.length ? await db.from('colleges').select('id, name, status').in('id', ids) : { data: [] as any[] }
  const byId = new Map(((cs || []) as any[]).map(c => [c.id, c]))
  const counts: Record<string, number> = {}
  for (const s of ['pending', 'approved', 'rejected']) {
    const { count } = await db.from('dentists').select('id', { count: 'exact', head: true }).eq('account_type', 'student').eq('student_id_status', s)
    counts[s] = count ?? 0
  }
  return {
    ready: true, counts,
    rows: list.map(d => {
      const c = d.college_id ? byId.get(d.college_id) : null
      return {
        id: d.id, name: d.name || 'Student', slug: d.slug || '', email: d.email || null, phone: d.phone || null,
        course: d.student_course || null, year: d.study_year ?? null, gradYear: d.graduation_year ?? null,
        college: d.college || '', collegeId: d.college_id || null, collegeName: c?.name || null, collegeStatus: c?.status || null,
        status: d.student_id_status, submittedAt: d.student_id_submitted_at, verifiedAt: d.student_verified_at, note: d.student_id_note,
      }
    }),
  }
}

/** Admin: approve (optionally moving the student to another college), or send back with a reason. */
export async function adminDecideStudentId(db: SupabaseClient, dentistId: string, action: 'approve' | 'reject' | 'revoke', opts: { note?: string; collegeId?: string | null } = {}): Promise<{ ok: boolean; error?: string }> {
  const { data } = await db.from('dentists').select('id, account_type, college_id').eq('id', dentistId).maybeSingle()
  const d = data as any
  if (!d || d.account_type !== 'student') return { ok: false, error: 'Student not found.' }
  const now = new Date().toISOString()
  if (action === 'approve') {
    let collegeId: string | null = d.college_id || null
    if (opts.collegeId && /^[0-9a-f-]{36}$/i.test(opts.collegeId)) {
      const { data: c } = await db.from('colleges').select('id, name, status, merged_into').eq('id', opts.collegeId).maybeSingle()
      if (c) collegeId = await followMerge(db, c as any)
    }
    if (!collegeId) collegeId = await ensureCollegeId(dentistId, db)
    const patch: Record<string, unknown> = { student_id_status: 'approved', student_verified_at: now, student_id_note: null }
    if (collegeId) {
      patch.college_id = collegeId
      const { data: c } = await db.from('colleges').select('name').eq('id', collegeId).maybeSingle()
      if (c) patch.college = (c as any).name
      await db.from('colleges').update({ status: 'confirmed' }).eq('id', collegeId).eq('status', 'new')
    }
    const { error } = await db.from('dentists').update(patch).eq('id', dentistId)
    if (error) return { ok: false, error: error.message }
    await safePush(dentistId, { title: 'Your college ID is approved', body: 'You are now a verified student on dentistIN.', url: '/verify', tag: 'student-id' })
    return { ok: true }
  }
  if (action === 'reject') {
    const note = String(opts.note || '').trim().slice(0, 300) || 'We could not read your college ID. Please upload a clear photo of the front of the card.'
    const { error } = await db.from('dentists').update({ student_id_status: 'rejected', student_verified_at: null, student_id_note: note }).eq('id', dentistId)
    if (error) return { ok: false, error: error.message }
    await safePush(dentistId, { title: 'Please upload your college ID again', body: note, url: '/verify', tag: 'student-id' })
    return { ok: true }
  }
  const { error } = await db.from('dentists').update({ student_id_status: 'none', student_verified_at: null }).eq('id', dentistId)
  return error ? { ok: false, error: error.message } : { ok: true }
}

/** Admin: colleges added by students that nobody confirmed yet, with how many students use each. */
export async function adminNewColleges(db: SupabaseClient): Promise<College[]> {
  const { data, error } = await db.from('colleges').select('id, name, city, status').eq('status', 'new').order('created_at', { ascending: false }).limit(200)
  if (error) return []
  const list = (data || []) as College[]
  if (!list.length) return []
  const { data: ds } = await db.from('dentists').select('college_id').in('college_id', list.map(c => c.id)).limit(5000)
  const n = new Map<string, number>()
  for (const r of (ds || []) as any[]) n.set(r.college_id, (n.get(r.college_id) || 0) + 1)
  return list.map(c => ({ ...c, students: n.get(c.id) || 0 }))
}

/** Admin: one college is a duplicate of another. Moves its students and remembers the merge. */
export async function adminMergeCollege(db: SupabaseClient, fromId: string, intoId: string): Promise<{ ok: boolean; error?: string }> {
  if (fromId === intoId) return { ok: false, error: 'Pick a different college.' }
  const { data: into } = await db.from('colleges').select('id, name, status, merged_into').eq('id', intoId).maybeSingle()
  if (!into) return { ok: false, error: 'College not found.' }
  const target = await followMerge(db, into as any)
  if (target === fromId) return { ok: false, error: 'Those are already the same college.' }
  const { data: t } = await db.from('colleges').select('name').eq('id', target).maybeSingle()
  await db.from('dentists').update({ college_id: target, college: (t as any)?.name || undefined }).eq('college_id', fromId)
  const { error } = await db.from('colleges').update({ status: 'merged', merged_into: target }).eq('id', fromId)
  if (error) return { ok: false, error: error.message }
  await db.from('colleges').update({ status: 'confirmed' }).eq('id', target).eq('status', 'new')
  return { ok: true }
}

export async function adminRenameCollege(db: SupabaseClient, id: string, name: string, confirm: boolean): Promise<{ ok: boolean; error?: string }> {
  const clean = cleanCollege(name)
  if (clean.length < 3) return { ok: false, error: 'Name is too short.' }
  const { error } = await db.from('colleges').update({ name: clean, ...(confirm ? { status: 'confirmed' } : {}) }).eq('id', id)
  if (error) return { ok: false, error: /unique|duplicate/i.test(error.message) ? 'Another college already has this name. Use Merge.' : error.message }
  await db.from('dentists').update({ college: clean }).eq('college_id', id)
  return { ok: true }
}

async function safePush(dentistId: string, msg: { title: string; body: string; url: string; tag: string }) {
  try { await notifyNetwork(dentistId, msg) } catch (err: any) { console.error('[colleges] push failed', err?.message) }
}
