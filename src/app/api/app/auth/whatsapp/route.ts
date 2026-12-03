// POST /api/app/auth/whatsapp { phone, otp }  (React Native app, Dec 2026)
// The code is sent by the website's /api/auth/whatsapp-otp/send (WhatsApp,
// SMS fallback). Same switch as the website: NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED.

import { NextRequest, NextResponse } from 'next/server'
import { guardRequest } from '@/lib/apiGuards'
import { dentistForPhone, mobile10, whatsappLoginEnabled } from '@/lib/whatsappLogin'
import { checkLoginCode, fail, serviceDb, sessionForEmail } from '@/lib/appApi'

export async function POST(request: NextRequest) {
  if (!whatsappLoginEnabled()) return fail('WhatsApp login is not available yet.', 404)
  const limited = guardRequest(request, 'app-whatsapp-verify', {
    max: 20, windowMs: 10 * 60 * 1000, retryAfterSeconds: 300,
    message: 'Too many attempts. Please wait a few minutes and try again.',
  })
  if (limited) return limited
  const body = await request.json().catch(() => null) as { phone?: unknown; otp?: unknown } | null
  const phone = mobile10(body?.phone)
  const otp = typeof body?.otp === 'string' ? body.otp.trim() : ''
  if (!phone) return fail('Enter your 10-digit mobile number.', 400)
  if (!/^\d{6}$/.test(otp)) return fail('Enter the 6-digit code.', 400)

  const db = serviceDb()
  const match = await dentistForPhone(db, phone).catch(() => ({ kind: 'none' as const }))
  if (match.kind !== 'one') return fail('That code has expired. Please ask for a new one.', 400)
  const wrong = await checkLoginCode(db, match.email, otp)
  if (wrong) return fail(wrong, 400)
  const session = await sessionForEmail(db, match.email)
  if (!session) return fail('Your profile has no login yet. Please sign in with your email once first.', 404)
  return NextResponse.json({ session })
}
