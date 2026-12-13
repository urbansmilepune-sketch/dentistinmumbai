/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// Daily MDS Question (approved by Ashish 12 Dec 2026,
// /mnt/project-files/student-engagement/mockup.html).
//
//   - One question a day (IST). Our own questions only, never copied exam
//     papers. Admin > MDS Questions holds the bank; a question can go live
//     only once 2 MDS dentists are named as checkers ("Checked By").
//   - The day's question is the oldest checked question that hasn't run
//     yet; it is picked the first time anyone opens it that day.
//   - Answer once. The explanation, reference and "% got it right" show
//     straight away, right or wrong. Report a Mistake goes to Admin.
//   - Streak: days in a row with an answer. One missed day per week (Mon to
//     Sun, IST) is forgiven, so one busy day doesn't break it.
//   - College ranking (this week): share of a college's VERIFIED students
//     (college ID approved) who answered each day. A college shows once it
//     has 10 verified students, so small colleges can win too.
//   - Who sees it: students, interns and No Clinic Yet dentists by default;
//     practising dentists can switch it on (dentists.mds_daily).
//   - Daily reminder: app/browser push at the hour the person picks.
//
// Round 2 (Ashish, 13 Dec 2026): 2 daily questions (slot 1 and 2) plus one
// Weekly Case question (kind 'weekly', live_on = the week's Monday). A bank
// written by dentistIN (source 'dentistin') goes live without named
// checkers; 'team' questions still need 2 MDS dentists. Nothing shows until
// the app has LAUNCH_STUDENTS students: the first day it does, the launch
// date is saved in mds_state and questions start that day.
//
// Off until MDS_DAILY_ENABLED=true. Needs mds-daily/1-run-in-supabase.sql
// (and student-verification/1 for the ranking).

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'
import { notifyNetwork } from '@/lib/push'

const DAY = 86400000
const IST = 330 * 60000
export const MIN_COLLEGE_STUDENTS = 10
/** Questions start the first day the app has this many student accounts. */
export const LAUNCH_STUDENTS = Number(process.env.MDS_LAUNCH_STUDENTS || 100)
export const DAILY_SLOTS = 2

export function mdsEnabled(): boolean {
  return process.env.MDS_DAILY_ENABLED === 'true'
}

export const MDS_SUBJECTS = [
  { slug: 'anatomy', label: 'Anatomy' },
  { slug: 'physiology', label: 'Physiology' },
  { slug: 'biochemistry', label: 'Biochemistry' },
  { slug: 'pathology', label: 'General Pathology' },
  { slug: 'microbiology', label: 'Microbiology' },
  { slug: 'pharmacology', label: 'Pharmacology' },
  { slug: 'medicine', label: 'General Medicine' },
  { slug: 'surgery', label: 'General Surgery' },
  { slug: 'dental-anatomy', label: 'Dental Anatomy' },
  { slug: 'dental-materials', label: 'Dental Materials' },
  { slug: 'oral-pathology', label: 'Oral Pathology' },
  { slug: 'oral-medicine', label: 'Oral Medicine and Radiology' },
  { slug: 'endodontics', label: 'Conservative and Endodontics' },
  { slug: 'prosthodontics', label: 'Prosthodontics' },
  { slug: 'periodontics', label: 'Periodontics' },
  { slug: 'orthodontics', label: 'Orthodontics' },
  { slug: 'pedodontics', label: 'Pedodontics' },
  { slug: 'oral-surgery', label: 'Oral Surgery' },
  { slug: 'public-health', label: 'Public Health Dentistry' },
] as const
export const subjectLabel = (s: string) => MDS_SUBJECTS.find(x => x.slug === s)?.label || 'General'

// ── Dates (IST) ──────────────────────────────────────────────────────
export function istDate(at = Date.now()): string {
  return new Date(at + IST).toISOString().slice(0, 10)
}
function addDays(d: string, n: number): string {
  return new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
}
/** Monday of the IST week holding this date. */
function weekStart(d: string): string {
  const dow = new Date(d + 'T00:00:00Z').getUTCDay() // 0 Sun
  return addDays(d, -((dow + 6) % 7))
}

// ── Who sees it ──────────────────────────────────────────────────────
export function seesDaily(d: { account_type?: string | null; mds_daily?: boolean | null } | null | undefined): boolean {
  if (!d) return false
  if (d.account_type === 'student' || d.account_type === 'no_clinic') return d.mds_daily !== false
  return d.mds_daily === true
}

// ── The day's question ───────────────────────────────────────────────
interface QRow {
  id: string; subject: string; question: string; options: string[]; correct: number
  explanation: string; reference: string | null; checked_by: string[]; status: string; live_on: string | null
  kind?: 'daily' | 'weekly'; slot?: number; source?: 'team' | 'dentistin'; title?: string | null
}
const Q_COLS = 'id, subject, question, options, correct, explanation, reference, checked_by, status, live_on, kind, slot, source, title'

// ── Launch (100 students) ────────────────────────────────────────────
let launchMemo: { at: number; v: { launchedOn: string | null; students: number } } | null = null
/** The launch date once the app has reached LAUNCH_STUDENTS students; saved the first time. */
export async function launchInfo(db: SupabaseClient = adminDb(), today = istDate()): Promise<{ launchedOn: string | null; students: number }> {
  if (launchMemo && (launchMemo.v.launchedOn || Date.now() - launchMemo.at < 5 * 60000)) return launchMemo.v
  const st = await db.from('mds_state').select('value').eq('key', 'launched_on').maybeSingle()
  // Before mds-two-a-day SQL: behave as before (live as soon as the flag is on).
  if (st.error) return { launchedOn: today, students: 0 }
  let v: { launchedOn: string | null; students: number }
  if (st.data) v = { launchedOn: String((st.data as any).value), students: LAUNCH_STUDENTS }
  else {
    const { count } = await db.from('dentists').select('id', { count: 'exact', head: true }).eq('account_type', 'student').eq('is_active', true)
    const students = count ?? 0
    if (students >= LAUNCH_STUDENTS) {
      await db.from('mds_state').upsert({ key: 'launched_on', value: today }, { onConflict: 'key', ignoreDuplicates: true })
      const again = await db.from('mds_state').select('value').eq('key', 'launched_on').maybeSingle()
      v = { launchedOn: again.data ? String((again.data as any).value) : today, students }
    } else v = { launchedOn: null, students }
  }
  launchMemo = { at: Date.now(), v }
  return v
}

/** On and launched (100 students reached): menus show the Daily MDS Question link. */
export async function mdsLive(db: SupabaseClient = adminDb()): Promise<boolean> {
  if (!mdsEnabled()) return false
  const today = istDate()
  const { launchedOn } = await launchInfo(db, today).catch(() => ({ launchedOn: null }))
  return !!launchedOn && launchedOn <= today
}

// ── The day's questions ──────────────────────────────────────────────
function liveReady(q: { source?: string | null; checked_by?: string[] | null }): boolean {
  return q.source === 'dentistin' || (Array.isArray(q.checked_by) && q.checked_by.filter(Boolean).length >= 2)
}

/** The question for one kind, day and slot, picking the next ready one the first time it is asked for. */
async function pickFor(db: SupabaseClient, kind: 'daily' | 'weekly', day: string, slot: number): Promise<QRow | null> {
  const cur = await db.from('mds_questions').select(Q_COLS).eq('kind', kind).eq('live_on', day).eq('slot', slot).maybeSingle()
  if (cur.error) {
    // Before mds-two-a-day SQL: the old one-a-day table.
    if (kind !== 'daily' || slot !== 1) return null
    const old = await db.from('mds_questions').select('id, subject, question, options, correct, explanation, reference, checked_by, status, live_on').eq('live_on', day).maybeSingle()
    return (old.data as QRow) || null
  }
  if (cur.data) return cur.data as QRow
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: next } = await db.from('mds_questions').select('id, checked_by, source').eq('kind', kind).eq('status', 'checked').is('live_on', null)
      .order('seq', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }).limit(20)
    const pick = ((next || []) as any[]).find(liveReady)
    if (!pick) return null
    const { error: upErr } = await db.from('mds_questions').update({ live_on: day, slot, updated_at: new Date().toISOString() }).eq('id', pick.id).is('live_on', null)
    const { data: again } = await db.from('mds_questions').select(Q_COLS).eq('kind', kind).eq('live_on', day).eq('slot', slot).maybeSingle()
    if (again) return again as QRow
    if (upErr) continue
  }
  return null
}

/** Today's daily questions (up to 2) and this week's Weekly Case, once launched. */
export async function todayQuestions(db: SupabaseClient = adminDb(), today = istDate()): Promise<QRow[]> {
  const { launchedOn } = await launchInfo(db, today)
  if (!launchedOn || launchedOn > today) return []
  const out: QRow[] = []
  for (let slot = 1; slot <= DAILY_SLOTS; slot++) {
    const q = await pickFor(db, 'daily', today, slot)
    if (q) out.push({ ...q, kind: q.kind || 'daily', slot: q.slot || slot })
  }
  const w = await pickFor(db, 'weekly', weekStart(today), 1)
  if (w) out.push(w)
  return out
}

/** Slot 1 of today (kept for callers that want one question). */
export async function todayQuestion(db: SupabaseClient = adminDb(), today = istDate()): Promise<QRow | null> {
  return (await todayQuestions(db, today)).find(q => (q.kind || 'daily') === 'daily') || null
}

// ── What a person sees ───────────────────────────────────────────────
export interface DailyItem {
  kind: 'daily' | 'weekly'; slot: number; title: string | null
  question: {
    id: string; number: number; subject: string; subjectLabel: string; text: string; options: string[]
    checkedBy: string[]; byDentistin: boolean
  }
  answered: null | { choice: number; correct: number; right: boolean; explanation: string; reference: string | null; pctRight: number; answers: number }
}
export interface DailyView {
  enabled: boolean
  sees: boolean
  /** Today's 2 questions, then this week's Weekly Case (13 Dec 2026). */
  items: DailyItem[]
  /** Before launch: students so far and the number needed. */
  launch: { launched: boolean; students: number; needed: number }
  /** First daily question and its answer: kept for app builds before 13 Dec 2026. */
  question: DailyItem['question'] | null
  answered: DailyItem['answered']
  streak: { current: number; best: number; week: boolean[]; skipUsed: boolean; accuracy: number | null; total: number }
  reminderHour: number | null
  college: { id: string; name: string } | null
  verifiedStudent: boolean
  student: boolean
}

export async function loadDaily(dentistId: string, db: SupabaseClient = adminDb()): Promise<DailyView> {
  const empty: DailyView = {
    enabled: mdsEnabled(), sees: false, items: [], launch: { launched: false, students: 0, needed: LAUNCH_STUDENTS },
    question: null, answered: null,
    streak: { current: 0, best: 0, week: [false, false, false, false, false, false, false], skipUsed: false, accuracy: null, total: 0 },
    reminderHour: null, college: null, verifiedStudent: false, student: false,
  }
  if (!mdsEnabled()) return empty
  const today = istDate()
  const li = await launchInfo(db, today)
  empty.launch = { launched: !!li.launchedOn && li.launchedOn <= today, students: li.students, needed: LAUNCH_STUDENTS }
  // Nothing shows on Home or the menu until launch day.
  if (!empty.launch.launched) return empty
  const { data: me, error } = await db.from('dentists').select('id, account_type, mds_daily, mds_reminder_hour').eq('id', dentistId).maybeSingle()
  if (error || !me) return empty
  const m = me as any
  const out: DailyView = { ...empty, sees: seesDaily(m), reminderHour: m.mds_reminder_hour ?? null, student: m.account_type === 'student' }
  // College + verified flag (student-verification SQL); soft if missing.
  const cv = await db.from('dentists').select('college_id, student_verified_at').eq('id', dentistId).maybeSingle()
  if (!cv.error && cv.data) {
    out.verifiedStudent = m.account_type === 'student' && !!(cv.data as any).student_verified_at
    const cid = (cv.data as any).college_id
    if (cid) {
      const { data: c } = await db.from('colleges').select('id, name').eq('id', cid).maybeSingle()
      if (c) out.college = { id: (c as any).id, name: (c as any).name }
    }
  }
  const qs = await todayQuestions(db, today)
  if (qs.length) {
    const [dailyBefore, weeklyBefore, mine] = await Promise.all([
      db.from('mds_questions').select('id', { count: 'exact', head: true }).eq('kind', 'daily').lt('live_on', today),
      db.from('mds_questions').select('id', { count: 'exact', head: true }).eq('kind', 'weekly').lt('live_on', weekStart(today)),
      db.from('mds_answers').select('question_id, choice, correct').eq('dentist_id', dentistId).in('question_id', qs.map(q => q.id)),
    ])
    const ans = new Map(((mine.data || []) as any[]).map(a => [a.question_id, a]))
    for (const q of qs) {
      const kind = q.kind || 'daily'
      const slot = q.slot || 1
      const a = ans.get(q.id)
      out.items.push({
        kind, slot, title: q.title ?? null,
        question: {
          id: q.id, number: kind === 'weekly' ? (weeklyBefore.count ?? 0) + 1 : (dailyBefore.count ?? 0) + slot,
          subject: q.subject, subjectLabel: subjectLabel(q.subject), text: q.question, options: q.options,
          checkedBy: (q.checked_by || []).filter(Boolean), byDentistin: q.source === 'dentistin',
        },
        answered: a ? { ...(await reveal(db, q)), choice: a.choice, right: !!a.correct } : null,
      })
    }
    const first = out.items.find(i => i.kind === 'daily')
    out.question = first?.question ?? null
    out.answered = first?.answered ?? null
  }
  out.streak = await streakFor(db, dentistId, today)
  return out
}

async function reveal(db: SupabaseClient, q: QRow) {
  const [{ count: all }, { count: right }] = await Promise.all([
    db.from('mds_answers').select('id', { count: 'exact', head: true }).eq('question_id', q.id),
    db.from('mds_answers').select('id', { count: 'exact', head: true }).eq('question_id', q.id).eq('correct', true),
  ])
  const answers = all ?? 0
  return {
    correct: q.correct, explanation: q.explanation, reference: q.reference,
    answers, pctRight: answers ? Math.round(((right ?? 0) / answers) * 100) : 0,
  }
}

export async function answerDaily(dentistId: string, questionId: string, choice: number, db: SupabaseClient = adminDb()): Promise<{ ok: true; view: DailyView } | { ok: false; error: string; status: number }> {
  if (!mdsEnabled()) return { ok: false, error: 'The Daily MDS Question opens soon.', status: 503 }
  if (!Number.isInteger(choice) || choice < 0 || choice > 3) return { ok: false, error: 'Pick an answer.', status: 400 }
  const today = istDate()
  const q = (await todayQuestions(db, today)).find(x => x.id === questionId)
  if (!q) return { ok: false, error: 'This question has closed. Here is today’s.', status: 409 }
  const { error } = await db.from('mds_answers').insert({ question_id: q.id, dentist_id: dentistId, choice, correct: choice === q.correct, day: today })
  if (error && !/duplicate|unique/i.test(error.message)) return { ok: false, error: 'Could not save. Please try again.', status: 500 }
  return { ok: true, view: await loadDaily(dentistId, db) }
}

export async function reportQuestion(dentistId: string, questionId: string, note: string, db: SupabaseClient = adminDb()): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(questionId)) return false
  const { error } = await db.from('mds_reports').insert({ question_id: questionId, dentist_id: dentistId, note: String(note || '').trim().slice(0, 500) || null })
  return !error || /duplicate|unique/i.test(error.message)
}

export async function setDailyPrefs(dentistId: string, p: { show?: boolean; reminderHour?: number | null }, db: SupabaseClient = adminDb()): Promise<boolean> {
  const patch: Record<string, unknown> = {}
  if (typeof p.show === 'boolean') patch.mds_daily = p.show
  if (p.reminderHour === null) patch.mds_reminder_hour = null
  else if (typeof p.reminderHour === 'number' && Number.isInteger(p.reminderHour) && p.reminderHour >= 6 && p.reminderHour <= 21) patch.mds_reminder_hour = p.reminderHour
  if (!Object.keys(patch).length) return false
  const { error } = await db.from('dentists').update(patch).eq('id', dentistId)
  return !error
}

// ── Streak ───────────────────────────────────────────────────────────
export function computeStreak(days: Set<string>, today: string): { current: number; best: number; skipUsed: boolean } {
  // Current: walk back from today (or yesterday if today isn't answered yet).
  let d = days.has(today) ? today : addDays(today, -1)
  let current = 0
  const skips = new Set<string>()
  for (let i = 0; i < 400; i++) {
    if (days.has(d)) { current++; d = addDays(d, -1); continue }
    const wk = weekStart(d)
    if (!skips.has(wk) && days.has(addDays(d, -1))) { skips.add(wk); d = addDays(d, -1); continue }
    break
  }
  // Best: same rule across all history.
  const sorted = Array.from(days).sort()
  let best = 0, run = 0, prev: string | null = null
  const used = new Set<string>()
  for (const day of sorted) {
    if (prev && day === addDays(prev, 1)) run++
    else if (prev && day === addDays(prev, 2) && !used.has(weekStart(addDays(prev, 1)))) { used.add(weekStart(addDays(prev, 1))); run++ }
    else run = 1
    best = Math.max(best, run)
    prev = day
  }
  return { current, best: Math.max(best, current), skipUsed: skips.has(weekStart(today)) }
}

async function streakFor(db: SupabaseClient, dentistId: string, today: string): Promise<DailyView['streak']> {
  const { data } = await db.from('mds_answers').select('day, correct').eq('dentist_id', dentistId).order('day', { ascending: false }).limit(500)
  const rows = (data || []) as Array<{ day: string; correct: boolean }>
  const days = new Set(rows.map(r => String(r.day).slice(0, 10)))
  const s = computeStreak(days, today)
  const mon = weekStart(today)
  const week = Array.from({ length: 7 }, (_, i) => days.has(addDays(mon, i)))
  const total = rows.length
  return { ...s, week, total, accuracy: total ? Math.round((rows.filter(r => r.correct).length / total) * 100) : null }
}

// ── College ranking (this week) ──────────────────────────────────────
export interface CollegeRank { id: string; name: string; students: number; pct: number; rank: number }

export async function collegeRanking(db: SupabaseClient = adminDb(), today = istDate()): Promise<{ ready: boolean; rows: CollegeRank[]; weekOf: string }> {
  const mon = weekStart(today)
  const daysSoFar = Math.round((Date.parse(today) - Date.parse(mon)) / DAY) + 1
  const { data: studs, error } = await db.from('dentists').select('id, college_id').eq('account_type', 'student')
    .not('student_verified_at', 'is', null).not('college_id', 'is', null).eq('is_active', true).limit(20000)
  if (error) return { ready: false, rows: [], weekOf: mon }
  const byCollege = new Map<string, string[]>()
  for (const s of (studs || []) as any[]) {
    const list = byCollege.get(s.college_id) || []
    list.push(s.id); byCollege.set(s.college_id, list)
  }
  const eligible = Array.from(byCollege.entries()).filter(([, ids]) => ids.length >= MIN_COLLEGE_STUDENTS)
  if (!eligible.length) return { ready: true, rows: [], weekOf: mon }
  const ids = eligible.flatMap(([, list]) => list)
  const answered = new Map<string, number>()
  for (let i = 0; i < ids.length; i += 500) {
    const { data } = await db.from('mds_answers').select('dentist_id, day').in('dentist_id', ids.slice(i, i + 500)).gte('day', mon).lte('day', today).limit(50000)
    // A student counts once a day, however many of the day's questions they answer.
    const seen = new Set<string>()
    for (const r of (data || []) as any[]) {
      const k = `${r.dentist_id}:${r.day}`
      if (seen.has(k)) continue
      seen.add(k)
      answered.set(r.dentist_id, (answered.get(r.dentist_id) || 0) + 1)
    }
  }
  const { data: cs } = await db.from('colleges').select('id, name').in('id', eligible.map(([id]) => id))
  const names = new Map(((cs || []) as any[]).map(c => [c.id, c.name]))
  const rows = eligible.map(([id, list]) => {
    const got = list.reduce((n, sid) => n + (answered.get(sid) || 0), 0)
    return { id, name: names.get(id) || 'College', students: list.length, pct: Math.round((got / (list.length * daysSoFar)) * 100), rank: 0 }
  }).sort((a, b) => b.pct - a.pct || b.students - a.students || a.name.localeCompare(b.name))
  rows.forEach((r, i) => { r.rank = i + 1 })
  return { ready: true, rows, weekOf: mon }
}

// ── Reminder (cron, hourly) ──────────────────────────────────────────
export async function sendReminders(db: SupabaseClient = adminDb(), now = Date.now()): Promise<{ hour: number; due: number; sent: number }> {
  const hour = new Date(now + IST).getUTCHours()
  if (!mdsEnabled()) return { hour, due: 0, sent: 0 }
  const today = istDate(now)
  // Launch day (or the first 9 AM after it): tell every student once.
  if (hour >= 9 && hour <= 20) await announceLaunch(db, today).catch(() => {})
  const qs = (await todayQuestions(db, today)).filter(x => (x.kind || 'daily') === 'daily')
  const q = qs[0]
  if (!q) return { hour, due: 0, sent: 0 }
  const { data } = await db.from('dentists').select('id, account_type, mds_daily').eq('mds_reminder_hour', hour).eq('is_active', true).limit(5000)
  const people = ((data || []) as any[]).filter(seesDaily)
  if (!people.length) return { hour, due: 0, sent: 0 }
  const { data: done } = await db.from('mds_answers').select('dentist_id').in('question_id', qs.map(x => x.id)).in('dentist_id', people.map(p => p.id))
  const answered = new Set(((done || []) as any[]).map(r => r.dentist_id))
  const due = people.filter(p => !answered.has(p.id))
  let sent = 0
  for (let i = 0; i < due.length; i += 20) {
    const res = await Promise.allSettled(due.slice(i, i + 20).map(p => notifyNetwork(p.id, {
      title: 'Today’s MDS Questions',
      body: `${qs.map(x => subjectLabel(x.subject)).join(' and ')} · takes a minute. Keep your streak going.`,
      url: '/mds', tag: `mds-${today}`,
    })))
    sent += res.filter(r => r.status === 'fulfilled' && r.value).length
  }
  return { hour, due: due.length, sent }
}

/** One phone alert to every student the first daytime hour after launch. */
async function announceLaunch(db: SupabaseClient, today: string): Promise<void> {
  const { launchedOn } = await launchInfo(db, today)
  if (!launchedOn || launchedOn > today) return
  const ins = await db.from('mds_state').insert({ key: 'launch_announced', value: today })
  if (ins.error) return // already sent (or table missing)
  const { data } = await db.from('dentists').select('id').eq('account_type', 'student').eq('is_active', true).limit(20000)
  const ids = ((data || []) as any[]).map(r => r.id as string)
  for (let i = 0; i < ids.length; i += 20) {
    await Promise.allSettled(ids.slice(i, i + 20).map(id => notifyNetwork(id, {
      title: 'Daily MDS Questions start today',
      body: '2 questions a day and a Weekly Case. Build your streak and lift your college in the ranking.',
      url: '/mds', tag: `mds-launch`,
    })))
  }
}

// ── Admin ────────────────────────────────────────────────────────────
export interface AdminQuestion extends QRow { created_at: string; answers: number; pctRight: number | null; reports: Array<{ id: string; note: string | null; status: string }> }

export async function adminQuestions(db: SupabaseClient, view: 'queue' | 'draft' | 'past' | 'retired'): Promise<{ ready: boolean; rows: AdminQuestion[]; counts: Record<string, number>; today: string }> {
  const today = istDate()
  let q = db.from('mds_questions').select(`${Q_COLS}, created_at`).limit(300)
  if (view === 'queue') q = q.eq('status', 'checked').or(`live_on.is.null,live_on.gte.${today}`).order('live_on', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true })
  else if (view === 'draft') q = q.eq('status', 'draft').order('created_at', { ascending: false })
  else if (view === 'past') q = q.lt('live_on', today).order('live_on', { ascending: false })
  else q = q.eq('status', 'retired').order('updated_at', { ascending: false })
  const { data, error } = await q
  if (error) return { ready: false, rows: [], counts: {}, today }
  const rows = (data || []) as any[]
  const ids = rows.map(r => r.id)
  const [ans, reps] = await Promise.all([
    ids.length ? db.from('mds_answers').select('question_id, correct').in('question_id', ids).limit(50000) : Promise.resolve({ data: [] as any[] }),
    ids.length ? db.from('mds_reports').select('id, question_id, note, status').in('question_id', ids).limit(2000) : Promise.resolve({ data: [] as any[] }),
  ])
  const stat = new Map<string, { n: number; r: number }>()
  for (const a of (ans.data || []) as any[]) { const s = stat.get(a.question_id) || { n: 0, r: 0 }; s.n++; if (a.correct) s.r++; stat.set(a.question_id, s) }
  const repBy = new Map<string, any[]>()
  for (const r of (reps.data || []) as any[]) { const l = repBy.get(r.question_id) || []; l.push({ id: r.id, note: r.note, status: r.status }); repBy.set(r.question_id, l) }
  const counts: Record<string, number> = {}
  const [c1, c2, c3] = await Promise.all([
    db.from('mds_questions').select('id', { count: 'exact', head: true }).eq('status', 'checked').is('live_on', null),
    db.from('mds_questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    db.from('mds_reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
  ])
  counts.ready = c1.count ?? 0; counts.draft = c2.count ?? 0; counts.openReports = c3.count ?? 0
  const [wk, li] = await Promise.all([
    db.from('mds_questions').select('id', { count: 'exact', head: true }).eq('status', 'checked').is('live_on', null).eq('kind', 'weekly'),
    launchInfo(db, today),
  ])
  counts.readyWeekly = wk.count ?? 0
  counts.students = li.students
  counts.launched = li.launchedOn ? 1 : 0
  return {
    ready: true, today, counts,
    rows: rows.map(r => {
      const s = stat.get(r.id)
      return { ...r, answers: s?.n || 0, pctRight: s?.n ? Math.round((s.r / s.n) * 100) : null, reports: repBy.get(r.id) || [] }
    }),
  }
}

export function readQuestionInput(b: any): { ok: true; value: Omit<QRow, 'id' | 'status' | 'live_on'> } | { ok: false; error: string } {
  const subject = MDS_SUBJECTS.find(s => s.slug === b?.subject)?.slug
  if (!subject) return { ok: false, error: 'Pick a subject.' }
  const question = String(b?.question || '').trim()
  if (question.length < 10 || question.length > 600) return { ok: false, error: 'The question should be 10 to 600 characters.' }
  const options = Array.isArray(b?.options) ? b.options.map((o: unknown) => String(o || '').trim().slice(0, 200)) : []
  if (options.length !== 4 || options.some((o: string) => !o)) return { ok: false, error: 'Add all 4 options.' }
  if (new Set(options.map((o: string) => o.toLowerCase())).size !== 4) return { ok: false, error: 'The 4 options must be different.' }
  const correct = Number(b?.correct)
  if (!Number.isInteger(correct) || correct < 0 || correct > 3) return { ok: false, error: 'Mark the correct option.' }
  const explanation = String(b?.explanation || '').trim()
  if (explanation.length < 10 || explanation.length > 1500) return { ok: false, error: 'Add an explanation (10 to 1,500 characters).' }
  const reference = String(b?.reference || '').trim().slice(0, 300) || null
  const checked_by = (Array.isArray(b?.checkedBy) ? b.checkedBy : []).map((x: unknown) => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 4)
  const kind: 'daily' | 'weekly' = b?.kind === 'weekly' ? 'weekly' : 'daily'
  const title = String(b?.title || '').trim().slice(0, 120) || null
  return { ok: true, value: { subject, question, options, correct, explanation, reference, checked_by, kind, title } }
}

/** Admin save: a question with 2+ checkers becomes 'checked' (ready to run); otherwise it stays a draft. */
export async function adminSaveQuestion(db: SupabaseClient, id: string | null, v: Omit<QRow, 'id' | 'status' | 'live_on'>): Promise<{ ok: boolean; error?: string }> {
  let status = v.checked_by.length >= 2 ? 'checked' : 'draft'
  if (id) {
    const { data: cur } = await db.from('mds_questions').select('live_on, status, source').eq('id', id).maybeSingle()
    // dentistIN's own bank goes live without named checkers (Ashish, 13 Dec 2026).
    if ((cur as any)?.source === 'dentistin') status = 'checked'
    if (!cur) return { ok: false, error: 'Question not found.' }
    const live = (cur as any).live_on && (cur as any).live_on <= istDate()
    // A question that already ran keeps its slot; fixing a mistake is still allowed.
    const patch: Record<string, unknown> = { ...v, updated_at: new Date().toISOString() }
    if ((cur as any).status !== 'retired') patch.status = live ? 'checked' : status
    if (live && status === 'draft') return { ok: false, error: 'A question that already ran needs 2 checkers.' }
    const { error } = await db.from('mds_questions').update(patch).eq('id', id)
    if (error) return { ok: false, error: error.message }
    // If the answer key changed on a question people already answered, re-mark their answers.
    if (live) {
      await db.from('mds_answers').update({ correct: true }).eq('question_id', id).eq('choice', v.correct)
      await db.from('mds_answers').update({ correct: false }).eq('question_id', id).neq('choice', v.correct)
    }
    return { ok: true }
  }
  const { error } = await db.from('mds_questions').insert({ ...v, status })
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function adminQuestionAction(db: SupabaseClient, id: string, action: 'retire' | 'restore' | 'unschedule' | 'report-fixed' | 'report-dismissed', reportId?: string): Promise<{ ok: boolean; error?: string }> {
  const now = new Date().toISOString()
  if (action === 'retire') {
    const { data: cur } = await db.from('mds_questions').select('live_on').eq('id', id).maybeSingle()
    if ((cur as any)?.live_on && (cur as any).live_on <= istDate()) return { ok: false, error: 'This question already ran. Edit it to fix a mistake instead.' }
    const { error } = await db.from('mds_questions').update({ status: 'retired', live_on: null, updated_at: now }).eq('id', id)
    return error ? { ok: false, error: error.message } : { ok: true }
  }
  if (action === 'restore') {
    const { data: cur } = await db.from('mds_questions').select('checked_by, source').eq('id', id).maybeSingle()
    const ok = !!cur && liveReady(cur as any)
    const { error } = await db.from('mds_questions').update({ status: ok ? 'checked' : 'draft', updated_at: now }).eq('id', id)
    return error ? { ok: false, error: error.message } : { ok: true }
  }
  if (action === 'unschedule') {
    const { error } = await db.from('mds_questions').update({ live_on: null, updated_at: now }).eq('id', id).gt('live_on', istDate())
    return error ? { ok: false, error: error.message } : { ok: true }
  }
  if (!reportId || !/^[0-9a-f-]{36}$/i.test(reportId)) return { ok: false, error: 'Report not found.' }
  const { error } = await db.from('mds_reports').update({ status: action === 'report-fixed' ? 'fixed' : 'dismissed' }).eq('id', reportId).eq('question_id', id)
  return error ? { ok: false, error: error.message } : { ok: true }
}
