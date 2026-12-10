// POST /api/admin/clinic-view/start { dentistId, reason, mode }
// Owner admin only (admin_users.role = 'superadmin'). Logs the access and
// returns a one-time link (2 minutes) that opens the dentist's clinic panel
// in a separate window on another domain. See src/lib/adminView.ts.

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createUserClient } from '@/lib/supabase/server'
import { serviceClient } from '@/lib/adminAuth'
import { signTicket } from '@/lib/adminView'
import { getCityBySlug, CITY_CONFIGS, CATCH_ALL_CITY } from '@/config/cities'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function requestHost(request: NextRequest): string {
  return (request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).hostname)
    .split(',')[0].trim().toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '')
}

export async function POST(request: NextRequest) {
  const userClient = await createUserClient()
  const { data: { user } } = await userClient.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  const db = serviceClient()
  const { data: adminRow } = await db.from('admin_users').select('role').ilike('email', user.email).maybeSingle()
  if (!adminRow) return NextResponse.json({ error: 'Not an admin' }, { status: 401 })
  if (adminRow.role !== 'superadmin') {
    return NextResponse.json({ error: 'Only the owner admin can open clinic panels.' }, { status: 403 })
  }

  const body = await request.json().catch(() => ({}))
  const dentistId = String(body?.dentistId || '')
  const reason = String(body?.reason || '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const mode = body?.mode === 'edit' ? 'edit' : 'view'
  if (!UUID.test(dentistId)) return NextResponse.json({ error: 'Bad dentist id' }, { status: 400 })
  if (reason.length < 3) return NextResponse.json({ error: 'Please give a reason.' }, { status: 400 })

  const { data: dentist } = await db.from('dentists').select('id, email, city, account_type').eq('id', dentistId).maybeSingle()
  if (!dentist?.email) return NextResponse.json({ error: 'This dentist has no sign-in email.' }, { status: 400 })
  if (dentist.city === 'student' || dentist.city === 'no-clinic' || (dentist.account_type && dentist.account_type !== 'dentist')) {
    return NextResponse.json({ error: 'This dentist has no clinic panel (Student or No Clinic Yet).' }, { status: 400 })
  }

  // Open on the dentist's own city domain. If that is the domain this admin
  // is on, use another one, so the admin's own sign-in here is not replaced.
  const here = requestHost(request)
  const production = process.env.VERCEL_ENV === 'production'
  let domain = getCityBySlug(dentist.city).domain
  if (domain === here) domain = CITY_CONFIGS[CATCH_ALL_CITY].domain
  if (domain === here) domain = CITY_CONFIGS.mumbai.domain
  const base = production ? `https://${domain}` : new URL(request.url).origin

  const { data: access, error } = await db.from('admin_clinic_access').insert({
    admin_email: user.email.toLowerCase(),
    dentist_id: dentist.id,
    reason,
    mode,
    host: production ? domain : new URL(request.url).host,
  }).select('id').single()
  if (error || !access) {
    return NextResponse.json({ error: 'Could not start. Has the clinic-panel SQL been run in Supabase?' }, { status: 500 })
  }

  const ticket = signTicket({ a: access.id, host: production ? domain : '', exp: Date.now() + 2 * 60 * 1000 })
  const url = new URL('/api/admin-view/enter', base)
  url.searchParams.set('t', ticket)
  if (!production) url.searchParams.set('__host', domain)
  return NextResponse.json({ url: url.toString(), sameWindowWarning: !production })
}
