// POST /api/app/auth/google { idToken }  (React Native app, Dec 2026)
// Native Google sign-in on the phone gives the app a Google ID token; this
// turns it into the same Supabase session the website's Google login makes.
// Only dentists with a profile on that email get in.

import { NextRequest, NextResponse } from 'next/server'
import { guardRequest } from '@/lib/apiGuards'
import { dentistByEmail, fail, serviceDb, sessionForGoogleIdToken } from '@/lib/appApi'

export async function POST(request: NextRequest) {
  const limited = guardRequest(request, 'app-google', { max: 20, windowMs: 10 * 60 * 1000 })
  if (limited) return limited
  const body = await request.json().catch(() => null) as { idToken?: unknown } | null
  const idToken = typeof body?.idToken === 'string' ? body.idToken : ''
  if (!idToken || idToken.length > 8192) return fail('Google sign-in failed. Please try again.', 400)
  const signedIn = await sessionForGoogleIdToken(idToken)
  if (!signedIn) return fail('Google sign-in failed. Please try again.', 401)
  if (!(await dentistByEmail(serviceDb(), signedIn.email))) {
    return fail(`No dentist profile uses ${signedIn.email}. Sign in with the email on your profile.`, 404)
  }
  return NextResponse.json({ session: signedIn.session })
}
