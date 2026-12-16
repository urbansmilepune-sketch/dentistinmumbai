import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendSMS } from '@/lib/sms'
import { guardRequest } from '@/lib/apiGuards'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Send the review OTP by SMS with the same DLT flow template the
// /api/reviews/otp route uses (MSG91_TEMPLATE_ID_REVIEW_OTP, set in Vercel).
// The old MSG91 OTP-API call read MSG91_OTP_TEMPLATE_ID, which was never set,
// and its result was ignored, so the profile "Write a Review" form said
// "OTP sent" while no SMS went out (launch test, 16 Dec 2026).
async function sendOTP(phone: string, otp: string): Promise<boolean> {
  const tpl = process.env.MSG91_TEMPLATE_ID_REVIEW_OTP || process.env.MSG91_TEMPLATE_ID_DENTIST_OTP
  if (!tpl) {
    console.error('[reviews] no review OTP SMS template set')
    return false
  }
  const result = await sendSMS(phone, tpl, [otp])
  if (!result.success) console.error('[reviews] OTP SMS failed', result)
  return !!result.success
}

// POST /api/reviews — step 1: send OTP, step 2: verify OTP and submit review
export async function POST(request: NextRequest) {
  const body = await request.json()
  const { action } = body

  if (action === 'send_otp') {
    // Each send is a paid SMS to a real number: cap per connection.
    const limited = guardRequest(request, 'reviews-otp', { max: 5, windowMs: 15 * 60 * 1000, message: 'Too many codes requested. Please wait a few minutes.' })
    if (limited) return limited
    const { phone } = body
    if (!phone || !/^\d{10}$/.test(phone.replace(/\s/g, ''))) {
      return NextResponse.json({ error: 'Valid 10-digit phone required' }, { status: 400 })
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString()
    const expires_at = new Date(Date.now() + 10 * 60 * 1000).toISOString() // 10 mins

    await supabase.from('review_otps').upsert({
      phone: phone.replace(/\s/g, ''), otp, expires_at, verified: false
    }, { onConflict: 'phone' })

    const sent = await sendOTP(phone.replace(/\s/g, ''), otp)
    if (!sent) return NextResponse.json({ error: 'Could not send the code right now. Please try again in a few minutes.' }, { status: 502 })
    return NextResponse.json({ success: true, message: 'OTP sent' })
  }

  if (action === 'submit_review') {
    // Stops guessing the 6-digit code by brute force.
    const limited = guardRequest(request, 'reviews-submit', { max: 10, windowMs: 15 * 60 * 1000, message: 'Too many tries. Please wait a few minutes.' })
    if (limited) return limited
    const { phone, otp, dentist_id, patient_name, rating, review_text, treatment } = body
    if (!phone || !otp || !dentist_id || !patient_name || !rating || !review_text) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    // Strict 1-5 integer check. parseInt would silently coerce "3.7" → 3,
    // "abc" → NaN (insert would 23514 against the reviews CHECK), and
    // "99" → 99 (DB constraint catches it, but only after the OTP is
    // burnt). Reject upfront so the patient can fix the value and retry
    // with the same OTP.
    const ratingNum = typeof rating === 'number' ? rating : Number(rating)
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return NextResponse.json({ error: 'Rating must be a whole number from 1 to 5' }, { status: 400 })
    }

    try {
      // Verify OTP. .maybeSingle() so a wrong code returns null cleanly
      // (the existing `if (!otpRecord)` then surfaces the friendly 400);
      // .single() would 500 the patient with a PGRST116 instead.
      const { data: otpRecord, error: otpErr } = await supabase
        .from('review_otps')
        .select('*')
        .eq('phone', phone.replace(/\s/g, ''))
        .eq('otp', otp)
        .eq('verified', false)
        .maybeSingle()

      if (otpErr) {
        console.error('[reviews] otp lookup failed', { code: otpErr.code, message: otpErr.message })
        return NextResponse.json({ error: 'Could not verify OTP — please try again' }, { status: 500 })
      }
      if (!otpRecord) return NextResponse.json({ error: 'Invalid OTP' }, { status: 400 })
      if (new Date(otpRecord.expires_at) < new Date()) return NextResponse.json({ error: 'OTP expired. Please resend.' }, { status: 400 })

      // Mark OTP as used
      await supabase.from('review_otps').update({ verified: true }).eq('phone', phone.replace(/\s/g, ''))

      // Submit review. .maybeSingle() because we want a clean null on the
      // off-chance the insert returns no row (RLS edge cases) rather than
      // letting .single() throw before we can surface a 500.
      const { data, error } = await supabase.from('reviews').insert({
        dentist_id, patient_name, patient_phone: phone.replace(/\s/g, ''),
        rating: ratingNum, review_text, treatment: treatment || null,
        status: 'pending', // Admin must approve
      }).select('id').maybeSingle()

      if (error || !data) {
        console.error('[reviews] insert failed', { code: error?.code, message: error?.message })
        return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 })
      }
      return NextResponse.json({ success: true, id: data.id })
    } catch (err: any) {
      console.error('[reviews] submit_review threw', { name: err?.name, message: err?.message })
      return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 })
    }
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
}
