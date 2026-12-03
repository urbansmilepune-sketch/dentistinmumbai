// POST /api/app/register  (React Native app, 3 Dec 2026)
// Sign-up from inside the app. Same profile as dentistinindia.in/join (it
// runs that route), but the dentist proves the email with a 6-digit code
// from /api/auth/email-otp/send instead of setting a password, and gets
// { session } back so the app opens signed in.
//
// city is a CITY_CONFIGS slug, or "other" with town: towns with no city
// site are listed on dentistin.in (the catch-all site) under that town.

import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { guardRequest } from '@/lib/apiGuards'
import { checkLoginCode, fail, serviceDb, sessionForEmail } from '@/lib/appApi'
import { POST as registerDentist } from '@/app/api/india/register/route'

export async function POST(request: NextRequest) {
  const limited = guardRequest(request, 'app-register', {
    max: 10, windowMs: 10 * 60 * 1000, retryAfterSeconds: 300,
    message: 'Too many attempts. Please wait a few minutes and try again.',
  })
  if (limited) return limited
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return fail('Invalid request', 400)
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const otp = typeof body.otp === 'string' ? body.otp.trim() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.', 400)
  if (!/^\d{6}$/.test(otp)) return fail('Enter the 6-digit code from your email.', 400)

  // Check the code first without using it up, so a form mistake (say, a
  // phone number typo) doesn't cost the dentist a new code.
  const db = serviceDb()
  const wrong = await checkLoginCode(db, email, otp, { keep: true })
  if (wrong) return fail(wrong, 400)

  // Create the profile through the website's own sign-up. The app signs in
  // with email codes, so the password is a long random one nobody sees
  // (they can set their own later with "Forgot password" on the website).
  const headers = new Headers({ 'Content-Type': 'application/json' })
  for (const h of ['x-forwarded-for', 'x-real-ip']) {
    const v = request.headers.get(h)
    if (v) headers.set(h, v)
  }
  const res = await registerDentist(new NextRequest(new URL('/api/india/register', request.url), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: body.name,
      email,
      phone: body.phone,
      password: randomBytes(24).toString('base64url'),
      specialization: body.specialization,
      city: body.city,
      town: body.town,
      clinic_name: body.clinic_name,
      experience_years: body.experience_years,
      mci_registration: body.mci_registration,
      linkedin_url: '',
      ref: body.ref,
      // Dental students (3 Dec 2026): course, college and graduation year
      // instead of a clinic and council number.
      account_type: body.account_type === 'student' || body.account_type === 'no_clinic' ? body.account_type : undefined,
      // Registered dentists with no clinic yet.
      place: body.place,
      open_to_work: body.open_to_work === true,
      open_to_work_roles: Array.isArray(body.open_to_work_roles) ? body.open_to_work_roles : undefined,
      student_course: body.student_course,
      student_branch: body.student_branch,
      college: body.college,
      study_year: body.study_year,
      graduation_year: body.graduation_year,
      student_place: body.student_place,
    }),
  }))
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string; message?: string; slug?: string; city?: string; student?: boolean }
  if (!res.ok || !data.success) return fail(data.error || 'Could not create your profile. Please try again.', res.status >= 400 ? res.status : 500)

  // Use the code up now, and sign the new dentist in.
  await checkLoginCode(db, email, otp)
  const session = await sessionForEmail(db, email)
  if (!session) return fail('Your profile is ready, but sign-in failed. Please sign in with your email.', 500)
  return NextResponse.json({ session, message: data.message, slug: data.slug, city: data.city, student: !!data.student })
}
