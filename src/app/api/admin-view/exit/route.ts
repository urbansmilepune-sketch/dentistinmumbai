// GET /api/admin-view/exit — leave an admin-opened clinic panel: close the
// access row, sign this window out (this window's session only, never the
// dentist's own devices), clear the cookie.

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { serviceClient } from '@/lib/adminAuth'
import { verifyAdminViewAllowExpired } from '@/lib/adminView'
import { ADMIN_VIEW_COOKIE } from '@/lib/adminViewToken'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const view = verifyAdminViewAllowExpired(request.cookies.get(ADMIN_VIEW_COOKIE)?.value)
  const u = new URL('/admin-view/left', request.url)
  if (request.nextUrl.searchParams.get('why') === 'time') u.searchParams.set('why', 'time')
  const response = NextResponse.redirect(u)
  response.cookies.set(ADMIN_VIEW_COOKIE, '', { path: '/', maxAge: 0 })
  if (!view) return response

  const db = serviceClient()
  await db.from('admin_clinic_access').update({ ended_at: new Date().toISOString() }).eq('id', view.a).is('ended_at', null)
  await db.from('admin_clinic_access_events').insert({ access_id: view.a, kind: 'exit', detail: request.nextUrl.searchParams.get('why') === 'time' ? 'time up' : null })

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
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  return response
}
