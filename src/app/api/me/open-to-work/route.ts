// POST /api/me/open-to-work — turn "Open to Work" on or off (3 Dec 2026).
//
// LinkedIn-style: a registered dentist (with or without a clinic) shows
// clinics they're looking for an associate, consultant, locum or teaching
// job. Students can't (they can't practise yet); the database trigger also
// keeps it off for them.
//
// Body: { open: boolean, roles?: string[], place?: string,
//        visibility?: 'clinics' | 'hidden', hideCurrent?: boolean, alerts?: boolean }
// (privacy + job alerts added 4 Dec 2026, src/lib/openToWorkPrivacy.ts)
// Works for the website (cookie session) and the app (Bearer token).

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { appDentist } from '@/lib/appApi'
import { OPEN_TO_WORK_ROLES } from '@/lib/student'

export const dynamic = 'force-dynamic'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- either Supabase client type
async function viewerEmail(request: NextRequest, db: any): Promise<string | null> {
  const fromApp = await appDentist(request, db)
  if (fromApp) return fromApp.email
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.email?.toLowerCase() || null
}

// GET: the current settings (the app's Open to Work screen, 4 Dec 2026).
export async function GET(request: NextRequest) {
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const email = await viewerEmail(request, db)
  if (!email) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { data: rows } = await db.from('dentists')
    .select('account_type, open_to_work, open_to_work_roles, open_to_work_place, open_to_work_visibility, open_to_work_hide_current, open_to_work_alerts')
    .eq('email', email).order('created_at', { ascending: true }).limit(1)
  const d = rows?.[0] as Record<string, unknown> | undefined
  if (!d) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 })
  return NextResponse.json({
    allowed: d.account_type !== 'student',
    open: !!d.open_to_work,
    roles: Array.isArray(d.open_to_work_roles) ? d.open_to_work_roles : [],
    place: (d.open_to_work_place as string) || '',
    visibility: d.open_to_work_visibility === 'hidden' ? 'hidden' : 'clinics',
    hideCurrent: d.open_to_work_hide_current !== false,
    alerts: d.open_to_work_alerts !== false,
    roleOptions: OPEN_TO_WORK_ROLES,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  let email: string | null = null
  const fromApp = await appDentist(request, db)
  if (fromApp) email = fromApp.email
  else {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    email = user?.email?.toLowerCase() || null
  }
  if (!email) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const { data: rows } = await db.from('dentists').select('id, account_type, open_to_work')
    .eq('email', email).order('created_at', { ascending: true }).limit(1)
  const me = rows?.[0] as { id: string; account_type?: string; open_to_work?: boolean } | undefined
  if (!me) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 })
  if (me.account_type === 'student') return NextResponse.json({ error: 'Open to Work is for registered dentists. You can turn it on after you switch to practising.' }, { status: 400 })

  const body = await request.json().catch(() => null) as { open?: unknown; roles?: unknown; place?: unknown; visibility?: unknown; hideCurrent?: unknown; alerts?: unknown } | null
  if (!body || typeof body.open !== 'boolean') return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const roles = Array.isArray(body.roles)
    ? body.roles.filter((r): r is string => typeof r === 'string' && (OPEN_TO_WORK_ROLES as readonly string[]).includes(r))
    : []
  const place = typeof body.place === 'string' ? body.place.trim().slice(0, 80) : ''

  const privacy: Record<string, unknown> = {}
  if (body.visibility === 'clinics' || body.visibility === 'hidden') privacy.open_to_work_visibility = body.visibility
  if (typeof body.hideCurrent === 'boolean') privacy.open_to_work_hide_current = body.hideCurrent
  if (typeof body.alerts === 'boolean') privacy.open_to_work_alerts = body.alerts
  const update = body.open
    ? {
        ...privacy,
        open_to_work: true,
        open_to_work_roles: roles.length ? roles : null,
        open_to_work_place: place || null,
        ...(me.open_to_work ? {} : { open_to_work_since: new Date().toISOString() }),
      }
    : { ...privacy, open_to_work: false }
  const { error } = await db.from('dentists').update(update).eq('id', me.id)
  if (error) {
    console.error('[open-to-work] update failed', me.id, error.message)
    return NextResponse.json({ error: 'Could not save right now. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ success: true, open: body.open, roles, place })
}
