// GET /api/admin-view/enter?t=<one-time ticket>
// Second half of "Open Their Clinic Panel" (see src/lib/adminView.ts). Runs
// on the dentist's domain: uses up the ticket, signs this window in as the
// dentist, sets the dn_admin_view cookie and opens their dashboard.

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { serviceClient } from '@/lib/adminAuth'
import { readTicket, signPayload, adminViewCookieOptions } from '@/lib/adminView'
import { ADMIN_VIEW_COOKIE, ADMIN_VIEW_MINUTES, type AdminViewPayload } from '@/lib/adminViewToken'

export const dynamic = 'force-dynamic'

function requestHost(request: NextRequest): string {
  return (request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).hostname)
    .split(',')[0].trim().toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '')
}

function fail(request: NextRequest, why: string) {
  const u = new URL('/admin-view/left', request.url)
  u.searchParams.set('why', why)
  return NextResponse.redirect(u)
}

export async function GET(request: NextRequest) {
  const ticket = readTicket(request.nextUrl.searchParams.get('t'))
  if (!ticket) return fail(request, 'expired')
  if (ticket.host && ticket.host !== requestHost(request)) return fail(request, 'expired')

  const db = serviceClient()
  // Single use: only a row that has not been entered yet.
  const { data: access } = await db.from('admin_clinic_access')
    .update({ entered_at: new Date().toISOString() })
    .eq('id', ticket.a).is('entered_at', null)
    .select('id, dentist_id, mode, reason').maybeSingle()
  if (!access) return fail(request, 'used')

  const { data: dentist } = await db.from('dentists').select('id, email, name').eq('id', access.dentist_id).maybeSingle()
  if (!dentist?.email) return fail(request, 'nodentist')

  const { data: link, error: linkErr } = await db.auth.admin.generateLink({ type: 'magiclink', email: dentist.email })
  const hashedToken = link?.properties?.hashed_token ?? null
  if (linkErr || !hashedToken) return fail(request, 'signin')

  const response = NextResponse.redirect(new URL('/for-dentists/dashboard', request.url))
  response.headers.set('Referrer-Policy', 'no-referrer')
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
  if (sessionErr) return fail(request, 'signin')

  const exp = Date.now() + ADMIN_VIEW_MINUTES * 60 * 1000
  const payload: AdminViewPayload = {
    a: access.id, d: dentist.id, m: access.mode === 'edit' ? 'edit' : 'view', exp,
    n: String(dentist.name || 'this dentist').slice(0, 80),
    r: String(access.reason || '').slice(0, 80),
  }
  response.cookies.set(ADMIN_VIEW_COOKIE, signPayload(payload), adminViewCookieOptions(exp))
  await db.from('admin_clinic_access_events').insert({ access_id: access.id, kind: 'enter', detail: payload.m })
  return response
}
