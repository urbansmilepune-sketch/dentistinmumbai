// Student sign-up (3 Dec 2026). Called from POST /api/india/register when
// the form sends account_type = 'student' (website /join and the app's
// Register screen, which runs that route).
//
// No clinic, specialization, experience or council number: a student gets a
// dentists row with account_type 'student' (the database pins city to
// 'student', so no city site or dentistin.in lists them) and a profile on
// dentistinindia.in only.

import { setCollege } from '@/lib/colleges'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NATIONAL_HOST } from '@/config/cities'
import { NATIONAL_FROM_EMAIL, sendAdminNewRegistrationAlert } from '@/lib/email'
import { validateHumanName, normalizeIndianMobile } from '@/lib/registrationGuards'
import { normalizeRefCode } from '@/lib/invites'
import { MDS_BRANCHES, NO_CLINIC_CITY, OPEN_TO_WORK_ROLES, STUDENT_CITY, STUDENT_COURSES, studentLine } from '@/lib/student'

const SPECIALIZATIONS = new Set([
  'General Dentist', 'Orthodontist', 'Implantologist', 'Endodontist', 'Periodontist',
  'Oral Surgeon', 'Pedodontist', 'Prosthodontist', 'Cosmetic Dentist',
])

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function cap(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

function intInRange(v: unknown, min: number, max: number): number | null {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? ''), 10)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}

function slugify(input: string): string {
  return input.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim()
    .replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 60)
}

async function uniqueSlug(admin: SupabaseClient, base: string): Promise<string> {
  let slug = base || 'student'
  for (let i = 2; i <= 20; i++) {
    const { data: clash } = await admin.from('dentists').select('id').eq('slug', slug).maybeSingle()
    if (!clash) return slug
    slug = `${base || 'student'}-${i}`
  }
  return `${base || 'student'}-${Date.now()}`
}

export async function registerStudent(payload: Record<string, unknown>, admin: SupabaseClient): Promise<NextResponse> {
  const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
  const name = cap(payload.name, 120)
  const email = cap(payload.email, 200)?.toLowerCase()
  const phone = normalizeIndianMobile(payload.phone)
  const password = typeof payload.password === 'string' ? payload.password : ''
  const course = cap(payload.student_course, 20)
  const branch = cap(payload.student_branch, 80)
  const college = cap(payload.college, 160)
  const place = cap(payload.student_place, 80)
  const thisYear = new Date().getFullYear()
  const studyYear = intInRange(payload.study_year, 1, 5)
  const gradYear = intInRange(payload.graduation_year, thisYear - 1, thisYear + 7)

  if (!name) return bad('Full name required')
  const nameErr = validateHumanName(name)
  if (nameErr) return bad(nameErr)
  if (!email || !EMAIL_RE.test(email)) return bad('Valid email required')
  if (!phone) return bad('Enter a valid 10-digit Indian mobile number.')
  if (password.length < 8) return bad('Password must be at least 8 characters')
  if (!course || !(STUDENT_COURSES as readonly string[]).includes(course)) return bad('Pick your course')
  if (course === 'MDS' && (!branch || !(MDS_BRANCHES as readonly string[]).includes(branch))) return bad('Pick your MDS branch')
  if (!college || college.length < 4) return bad('Enter your college name')
  if (gradYear === null) return bad('Enter the year you expect to graduate')

  const [{ data: dupDentist }, { data: dupReg }] = await Promise.all([
    admin.from('dentists').select('id').eq('email', email).maybeSingle(),
    admin.from('dentist_registrations').select('id').eq('email', email).maybeSingle(),
  ])
  if (dupDentist || dupReg) return bad('An account with this email already exists. Try signing in instead.', 409)

  const { data: created, error: signupErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: name, account_type: 'student' },
  })
  if (signupErr || !created?.user) {
    const msg = signupErr?.message || ''
    const exists = (signupErr as { code?: string })?.code === 'email_exists' || signupErr?.status === 422 || /already.*(registered|exists)/i.test(msg)
    if (exists) {
      return NextResponse.json({ error: 'This email is already registered. Please sign in instead — or use "Forgot password" to reset it.', code: 'email_exists' }, { status: 409 })
    }
    return bad(msg ? `Could not create account: ${msg}` : 'Could not create account. Please try again in a moment.', 500)
  }

  const slug = await uniqueSlug(admin, slugify(name))
  const row = {
    email, name, phone, whatsapp: phone, slug,
    clinic_name: null, address: '', sub_area: null, bio: '', website: '',
    qualifications: course === 'MDS' ? `BDS, MDS (pursuing)` : 'BDS (pursuing)',
    specialties: [],
    mci_number: null,
    is_active: true, is_verified: false, tier: 'free',
    city: STUDENT_CITY,
    account_type: 'student',
    student_course: course,
    student_branch: course === 'MDS' ? branch : null,
    college, study_year: course === 'BDS Intern' ? null : studyYear,
    graduation_year: gradYear, student_place: place,
    // The clinic setup wizard is for practising dentists only.
    onboarding_completed: true,
  }
  const { error: dentErr } = await admin.from('dentists').insert(row)
  if (dentErr) {
    console.error('[student/register] dentists insert failed', { email, detail: dentErr.message })
    await admin.auth.admin.deleteUser(created.user.id).catch(err =>
      console.error('[student/register] auth rollback failed — orphaned auth user', created.user.id, err))
    return bad('Could not create your profile. Please try again in a moment.', 500)
  }

  // Match the typed college to the college list (12 Dec 2026). Best effort.
  try {
    const { data: me } = await admin.from('dentists').select('id').eq('email', email).maybeSingle()
    if (me) await setCollege((me as { id: string }).id, college, admin)
  } catch { /* fine before the student-verification SQL runs */ }

  const refCode = normalizeRefCode(payload?.ref)
  if (refCode) {
    const { error: refErr } = await admin.from('dentists').update({ ref: refCode }).eq('email', email)
    if (refErr) console.warn('[student/register] could not save invite ref', refCode, refErr.message)
  }

  await sendAdminNewRegistrationAlert({
    dentistName: name,
    clinicName: `Student: ${studentLine(row)}`,
    city: place || 'Student (dentistinindia.in only)',
    area: '',
    phone, email,
    refNo: `STU-${Date.now().toString(36).toUpperCase()}`,
  }).catch(console.error)

  const RESEND_KEY = process.env.RESEND_API_KEY
  if (RESEND_KEY) {
    const html = `
      <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0F1923;">
        <div style="padding: 28px 32px; background: linear-gradient(135deg, #1877F2, #1D4ED8); color: #fff; border-radius: 14px 14px 0 0;">
          <h1 style="font-size: 22px; margin: 0;">Welcome to ${NATIONAL_HOST}</h1>
          <p style="margin: 8px 0 0; font-size: 14px; opacity: 0.85;">India's professional network for dentists</p>
        </div>
        <div style="padding: 28px 32px; background: #fff; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 14px 14px;">
          <p style="font-size: 15px; line-height: 1.6;">Hi ${name},</p>
          <p style="font-size: 15px; line-height: 1.65; color: #475569;">
            Your student profile is live on
            <a href="https://${NATIONAL_HOST}/professional/${slug}" style="color: #1D4ED8; font-weight: 600;">dentistinindia.in</a>.
            Follow dentists, learn from real cases, join the discussions and share your own cases with your guide's name.
          </p>
          <p style="font-size: 15px; line-height: 1.65; color: #475569;">When you graduate, tap <strong>Switch to Practising</strong> on your profile to add your registration number and clinic. Your followers and cases stay with you.</p>
          <p style="margin-top: 24px;">
            <a href="https://${NATIONAL_HOST}/for-dentists/login" style="display: inline-block; padding: 12px 22px; background: #1D4ED8; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 700;">Sign in to your profile →</a>
          </p>
          <p style="font-size: 12px; color: #94A3B8; margin-top: 28px;">© ${new Date().getFullYear()} DentistIn. All rights reserved.</p>
        </div>
      </div>`
    fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: `DentistIn <${NATIONAL_FROM_EMAIL}>`, to: email, subject: 'Your student profile on DentistIn', html }),
    }).catch(() => {})
  }

  return NextResponse.json({
    success: true,
    slug,
    city: STUDENT_CITY,
    student: true,
    message: `Profile created! Your student profile on ${NATIONAL_HOST} is live. It isn't shown on patient sites.`,
  })
}

// Registered dentist with no clinic yet (3 Dec 2026, Ashish): graduated,
// has a council registration number, but no clinic to list. A dentists row
// with account_type 'no_clinic' (the database pins city to 'no-clinic', so
// no city site or dentistin.in lists them and nobody can book them). They
// are a registered dentist everywhere on dentistinindia.in, can switch on
// Open to Work, and add a clinic later from /professional/me/switch.
export async function registerNoClinic(payload: Record<string, unknown>, admin: SupabaseClient): Promise<NextResponse> {
  const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
  const name = cap(payload.name, 120)
  const email = cap(payload.email, 200)?.toLowerCase()
  const phone = normalizeIndianMobile(payload.phone)
  const password = typeof payload.password === 'string' ? payload.password : ''
  const specialization = cap(payload.specialization, 60)
  const mci = cap(payload.mci_registration, 60)
  const experience = intInRange(payload.experience_years, 0, 80) ?? 0
  const place = cap(payload.place, 80)
  const openToWork = payload.open_to_work === true
  const roles = Array.isArray(payload.open_to_work_roles)
    ? payload.open_to_work_roles.filter((r): r is string => typeof r === 'string' && (OPEN_TO_WORK_ROLES as readonly string[]).includes(r))
    : []

  if (!name) return bad('Full name required')
  const nameErr = validateHumanName(name)
  if (nameErr) return bad(nameErr)
  if (!email || !EMAIL_RE.test(email)) return bad('Valid email required')
  if (!phone) return bad('Enter a valid 10-digit Indian mobile number.')
  if (password.length < 8) return bad('Password must be at least 8 characters')
  if (!specialization || !SPECIALIZATIONS.has(specialization)) return bad('Pick a specialization')
  if (!mci) return bad('State Dental Council registration number required')

  const [{ data: dupDentist }, { data: dupReg }] = await Promise.all([
    admin.from('dentists').select('id').eq('email', email).maybeSingle(),
    admin.from('dentist_registrations').select('id').eq('email', email).maybeSingle(),
  ])
  if (dupDentist || dupReg) return bad('An account with this email already exists. Try signing in instead.', 409)

  const { data: created, error: signupErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: name, account_type: 'no_clinic' },
  })
  if (signupErr || !created?.user) {
    const msg = signupErr?.message || ''
    const exists = (signupErr as { code?: string })?.code === 'email_exists' || signupErr?.status === 422 || /already.*(registered|exists)/i.test(msg)
    if (exists) {
      return NextResponse.json({ error: 'This email is already registered. Please sign in instead — or use "Forgot password" to reset it.', code: 'email_exists' }, { status: 409 })
    }
    return bad(msg ? `Could not create account: ${msg}` : 'Could not create account. Please try again in a moment.', 500)
  }

  const slug = await uniqueSlug(admin, slugify(name) || 'dentist')
  const now = new Date().toISOString()
  const row = {
    email, name, phone, whatsapp: phone, slug,
    clinic_name: null, address: '', sub_area: null, bio: '', website: '',
    qualifications: specialization,
    specialties: [specialization],
    experience_years: experience,
    mci_number: mci,
    verify_requested_at: now,
    is_active: true, is_verified: false, tier: 'free',
    city: NO_CLINIC_CITY,
    account_type: 'no_clinic',
    student_place: place,
    open_to_work: openToWork,
    open_to_work_roles: openToWork && roles.length ? roles : null,
    open_to_work_place: openToWork ? place : null,
    open_to_work_since: openToWork ? now : null,
    // The clinic setup wizard runs when they add a clinic.
    onboarding_completed: true,
  }
  const { error: dentErr } = await admin.from('dentists').insert(row)
  if (dentErr) {
    console.error('[no-clinic/register] dentists insert failed', { email, detail: dentErr.message })
    await admin.auth.admin.deleteUser(created.user.id).catch(err =>
      console.error('[no-clinic/register] auth rollback failed — orphaned auth user', created.user.id, err))
    return bad('Could not create your profile. Please try again in a moment.', 500)
  }

  const refCode = normalizeRefCode(payload?.ref)
  if (refCode) {
    const { error: refErr } = await admin.from('dentists').update({ ref: refCode }).eq('email', email)
    if (refErr) console.warn('[no-clinic/register] could not save invite ref', refCode, refErr.message)
  }

  await sendAdminNewRegistrationAlert({
    dentistName: name,
    clinicName: `No clinic yet${openToWork ? ' (Open to Work)' : ''} · Reg ${mci}`,
    city: place || 'No clinic (dentistinindia.in only)',
    area: '',
    phone, email,
    refNo: `NC-${Date.now().toString(36).toUpperCase()}`,
  }).catch(console.error)

  return NextResponse.json({
    success: true,
    slug,
    city: NO_CLINIC_CITY,
    noClinic: true,
    message: `Profile created! Your dentist profile on ${NATIONAL_HOST} is live. If your city has a DentistIn site, patients see you there as a Consultant Dentist with no own clinic. We'll check your registration number within a day.`,
  })
}
