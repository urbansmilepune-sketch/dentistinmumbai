// POST /api/app/auth/email { email, otp }  (React Native app, Dec 2026)
// The code itself is sent by the website's /api/auth/email-otp/send. On a
// right code this returns { session } for the app to keep on the phone.

import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { guardRequest } from '@/lib/apiGuards'
import { canUseApp, checkLoginCode, fail, serviceDb, sessionForEmail } from '@/lib/appApi'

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
  if (!isStoreReviewLogin(email, otp)) {
    const wrong = await checkLoginCode(db, email, otp)
    if (wrong) return fail(wrong, 400)
  }
  // Dentists, and (phase 5) the clinic team members they invited from Team.
  const who = await canUseApp(db, email)
  if (who === 'pending') return fail('Your clinic invited you, but the invite is not accepted yet. Open the invite email, tap Accept, then sign in here.', 403)
  if (who === 'none') return fail('No dentist profile uses this email. Tap Register your clinic below to make one.', 404)
  const session = await sessionForEmail(db, email)
  if (!session) return fail('Could not sign you in. Please ask for a new code.', 500)
  return NextResponse.json({ session })
}

// App store reviewers (Google Play, Apple) can't receive our login codes, so
// one review-only email may sign in with a fixed code. Off unless BOTH
// APP_REVIEW_EMAIL and APP_REVIEW_CODE (6 digits) are set in Vercel, and it
// only works for that one email. Remove them after review to switch it off.
function isStoreReviewLogin(email: string, otp: string): boolean {
  const reviewEmail = (process.env.APP_REVIEW_EMAIL || '').trim().toLowerCase()
  const reviewCode = (process.env.APP_REVIEW_CODE || '').trim()
  if (!reviewEmail || !/^\d{6}$/.test(reviewCode) || email !== reviewEmail) return false
  const a = Buffer.from(otp)
  const b = Buffer.from(reviewCode)
  return a.length === b.length && timingSafeEqual(a, b)
}
