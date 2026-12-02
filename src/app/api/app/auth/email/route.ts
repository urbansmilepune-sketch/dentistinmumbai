// POST /api/app/auth/email { email, otp }  (React Native app, Dec 2026)
// The code itself is sent by the website's /api/auth/email-otp/send. On a
// right code this returns { session } for the app to keep on the phone.

import { NextRequest, NextResponse } from 'next/server'
import { guardRequest } from '@/lib/apiGuards'
import { checkLoginCode, dentistByEmail, fail, serviceDb, sessionForEmail } from '@/lib/appApi'

export async function POST(request: NextRequest) {
  const limited = guardRequest(request, 'app-email-verify', {
    max: 20, windowMs: 10 * 60 * 1000, retryAfterSeconds: 300,
    message: 'Too many attempts. Please wait a few minutes and try again.',
  })
  if (limited) return limited
  const body = await request.json().catch(() => null) as { email?: unknown; otp?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const otp = typeof body?.otp === 'string' ? body.otp.trim() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.', 400)
  if (!/^\d{6}$/.test(otp)) return fail('Enter the 6-digit code from your email.', 400)

  const db = serviceDb()
  const wrong = await checkLoginCode(db, email, otp)
  if (wrong) return fail(wrong, 400)
  if (!(await dentistByEmail(db, email))) return fail('No dentist profile uses this email. Register on dentistinindia.in first.', 404)
  const session = await sessionForEmail(db, email)
  if (!session) return fail('Could not sign you in. Please ask for a new code.', 500)
  return NextResponse.json({ session })
}
