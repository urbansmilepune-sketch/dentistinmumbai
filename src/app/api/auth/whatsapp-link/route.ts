// POST /api/auth/whatsapp-link — the "Continue to my case" button on /wa/<token>.
// Checks the signed token from our WhatsApp reply, signs that dentist in on
// this domain (same generateLink → verifyOtp pattern as remember-me) and
// sends them to /cases/new, where their WhatsApp photos are filled in.
import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { checkWaLoginToken } from '@/lib/waLoginLink'
import { REMEMBER_COOKIE, rememberCookieOptions, issueRememberToken } from '@/lib/auth/rememberMe'

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null)
  const token = String(form?.get('token') || '')
  // to=alerts: the WhatsApp activity summary link opens /alerts instead.
  // to=week: the Monday "Your week" recap opens /week.
  const toRaw = String(form?.get('to') || '')
  // to=first-case: the first-case nudge opens /first-case.
  // to=consultants: visiting-consultant WhatsApp messages open /consultants/requests.
  // to=messages (+ chat=<id>): private-message invite and unread nudge open the inbox or the chat.
  const chatRaw = String(form?.get('chat') || '')
  const chat = /^[0-9a-f-]{36}$/i.test(chatRaw) ? chatRaw : ''
  const to = toRaw === 'alerts' || toRaw === 'week' || toRaw === 'first-case' ? toRaw
    : toRaw === 'consultants' ? 'consultants/requests'
    : toRaw === 'messages' ? (chat ? `messages/${chat}` : 'messages')
    // to=jobs: job alerts open /jobs; to=my-jobs (+ chat=<job id>): new-applicant WhatsApps open the applicants (4 Dec 2026).
    : toRaw === 'jobs' ? 'jobs'
    // to=communities: the weekly community nudge opens /communities (6 Dec 2026).
    : toRaw === 'communities' ? 'communities'
    : toRaw === 'my-jobs' ? (chat ? `jobs/mine/${chat}` : 'jobs/mine') : null
  const back = (err: boolean) => NextResponse.redirect(new URL(
    err ? `/wa/${encodeURIComponent(token)}?error=1${to ? `&to=${toRaw}${chat ? `&chat=${chat}` : ''}` : ''}` : (to ? `/${to}` : '/cases/new'),
    request.url,
  ), 303)

  const check = checkWaLoginToken(token)
  if (!check.ok) return back(true)

  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: dentist } = await admin.from('dentists').select('id, email, is_active').eq('id', check.dentistId).maybeSingle()
  if (!dentist?.email || dentist.is_active === false) return back(true)

  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email: dentist.email })
  const hashedToken = link?.properties?.hashed_token ?? null
  if (linkErr || !hashedToken) return back(true)

  const response = back(false)
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )
  const { error: sessionErr } = await supabase.auth.verifyOtp({ token_hash: hashedToken, type: 'email' })
  if (sessionErr) return back(true)

  // Keep them signed in on dentistinindia.in for 30 days, like the other logins.
  const cookieValue = await issueRememberToken(admin, dentist.id)
  if (cookieValue) response.cookies.set(REMEMBER_COOKIE, cookieValue, rememberCookieOptions())
  return response
}
