// POST /api/auth/whatsapp-otp/verify { phone, otp }
// Checks the code from /api/auth/whatsapp-otp/send and signs the dentist in,
// exactly like /api/auth/email-otp/verify (the code is stored against the
// profile's email in email_otps).

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import { createClient } from '@/lib/supabase/server'
import { REMEMBER_COOKIE, rememberCookieOptions, issueRememberToken } from '@/lib/auth/rememberMe'
import { guardRequest } from '@/lib/apiGuards'
import { MAX_OTP_ATTEMPTS, failedAttemptsFor, recordFailedAttempt } from '@/lib/otpAttempts'
import { dentistForPhone, mobile10, whatsappLoginEnabled } from '@/lib/whatsappLogin'

export async function POST(request: NextRequest) {
  if (!whatsappLoginEnabled()) return NextResponse.json({ error: 'WhatsApp login is not available yet.' }, { status: 404 })
  const limited = guardRequest(request, 'whatsapp-otp-verify', {
    max: 20, windowMs: 10 * 60 * 1000, retryAfterSeconds: 300,
    message: 'Too many attempts. Please wait a few minutes and try again.',
  })
  if (limited) return limited

  const body = await request.json().catch(() => null) as { phone?: unknown; otp?: unknown } | null
  const phone = mobile10(body?.phone)
  const otp = typeof body?.otp === 'string' ? body.otp.trim() : ''
  if (!phone) return NextResponse.json({ error: 'Enter your 10-digit mobile number.' }, { status: 400 })
  if (!/^\d{6}$/.test(otp)) return NextResponse.json({ error: 'Enter the 6-digit code.' }, { status: 400 })

  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const match = await dentistForPhone(admin, phone).catch(() => ({ kind: 'none' as const }))
  if (match.kind !== 'one') return NextResponse.json({ error: 'That code has expired. Please ask for a new one.' }, { status: 400 })
  const email = match.email

  const { data: row } = await admin.from('email_otps').select('*')
    .eq('email', email).is('used_at', null).gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!row) return NextResponse.json({ error: 'That code has expired or was already used. Please ask for a new one.' }, { status: 400 })
  if (failedAttemptsFor(row) >= MAX_OTP_ATTEMPTS) {
    return NextResponse.json({ error: 'Too many wrong codes. Please ask for a new one.' }, { status: 429 })
  }
  if (!(await bcrypt.compare(otp, row.otp_hash))) {
    const fails = await recordFailedAttempt(admin, 'email_otps', row)
    if (fails >= MAX_OTP_ATTEMPTS) {
      await admin.from('email_otps').update({ used_at: new Date().toISOString() }).eq('id', row.id)
      return NextResponse.json({ error: 'Too many wrong codes. Please ask for a new one.' }, { status: 429 })
    }
    return NextResponse.json({ error: 'Incorrect code. Please check and try again.' }, { status: 400 })
  }
  await admin.from('email_otps').update({ used_at: new Date().toISOString() }).eq('id', row.id)

  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  const hashedToken = link?.properties?.hashed_token ?? null
  if (linkErr || !hashedToken) {
    console.error('[auth/whatsapp-otp/verify] generateLink failed', linkErr?.message)
    return NextResponse.json({ error: 'Your profile has no login yet. Please sign in with your email once first.' }, { status: 404 })
  }
  const supabase = await createClient()
  const { error: sessionErr } = await supabase.auth.verifyOtp({ token_hash: hashedToken, type: 'email' })
  if (sessionErr) {
    console.error('[auth/whatsapp-otp/verify] verifyOtp failed', sessionErr.message)
    return NextResponse.json({ error: 'Could not complete sign-in. Please ask for a new code.' }, { status: 500 })
  }

  const response = NextResponse.json({ success: true })
  const { data: dentist } = await admin.from('dentists').select('id').eq('email', email).limit(1).maybeSingle()
  if (dentist?.id) {
    const cookieValue = await issueRememberToken(admin, dentist.id)
    if (cookieValue) response.cookies.set(REMEMBER_COOKIE, cookieValue, rememberCookieOptions())
  }
  return response
}
