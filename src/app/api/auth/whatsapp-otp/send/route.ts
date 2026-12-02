// POST /api/auth/whatsapp-otp/send { phone, via?: 'sms' }
// Sends a 6-digit login code to the dentist whose profile has this mobile
// number: on WhatsApp first, by SMS if WhatsApp fails or via=sms.
// See src/lib/whatsappLogin.ts.

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import { randomInt } from 'crypto'
import { guardRequest } from '@/lib/apiGuards'
import { dentistForPhone, mobile10, whatsappLoginEnabled } from '@/lib/whatsappLogin'
import { sendLoginCodeWhatsApp } from '@/lib/whatsapp'
import { sendSMS } from '@/lib/sms'

export async function POST(request: NextRequest) {
  if (!whatsappLoginEnabled()) return NextResponse.json({ error: 'WhatsApp login is not available yet.' }, { status: 404 })
  const limited = guardRequest(request, 'whatsapp-otp-send', {
    max: 10, windowMs: 10 * 60 * 1000, retryAfterSeconds: 300,
    message: 'Too many requests. Please wait a few minutes and try again.',
  })
  if (limited) return limited

  const body = await request.json().catch(() => null) as { phone?: unknown; via?: unknown } | null
  const phone = mobile10(body?.phone)
  if (!phone) return NextResponse.json({ error: 'Enter your 10-digit mobile number.' }, { status: 400 })
  const smsOnly = body?.via === 'sms'

  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  let match
  try { match = await dentistForPhone(admin, phone) } catch (e) {
    console.error('[auth/whatsapp-otp/send] lookup failed', (e as Error).message)
    return NextResponse.json({ error: 'Could not send the code. Please try again.' }, { status: 500 })
  }
  if (match.kind === 'none') {
    return NextResponse.json({ error: 'No DentistIn profile uses this number. Sign in with your email instead, or add this number to your profile.' }, { status: 404 })
  }
  if (match.kind === 'many') {
    return NextResponse.json({ error: 'This number is on more than one dentist profile. Please sign in with your email instead.' }, { status: 409 })
  }
  const email = match.email

  // Same cap as email codes: 3 per account per 10 minutes.
  const windowStart = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  const { count } = await admin.from('email_otps')
    .select('*', { count: 'exact', head: true })
    .eq('email', email).gt('created_at', windowStart)
  if ((count ?? 0) >= 3) {
    return NextResponse.json({ error: 'Too many requests. Please wait 10 minutes before asking for another code.' }, { status: 429 })
  }

  const otp = String(randomInt(100000, 1000000))
  const { error: insertErr } = await admin.from('email_otps').insert({
    email, otp_hash: await bcrypt.hash(otp, 10), expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  })
  if (insertErr) {
    console.error('[auth/whatsapp-otp/send] insert failed', insertErr.message)
    return NextResponse.json({ error: 'Could not send the code. Please try again.' }, { status: 500 })
  }

  if (!smsOnly) {
    const wa = await sendLoginCodeWhatsApp({ phone, code: otp })
    if (wa.success) return NextResponse.json({ success: true, via: 'whatsapp', phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` })
    console.error('[auth/whatsapp-otp/send] WhatsApp failed, trying SMS', wa.error)
  }
  const tpl = process.env.MSG91_TEMPLATE_ID_DENTIST_OTP || process.env.MSG91_TEMPLATE_ID_REVIEW_OTP || ''
  const sms = tpl ? await sendSMS(phone, tpl, [otp]) : { success: false as const }
  if (sms.success) return NextResponse.json({ success: true, via: 'sms', phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` })
  return NextResponse.json({ error: 'Could not send the code to this number. Please sign in with your email.' }, { status: 502 })
}
