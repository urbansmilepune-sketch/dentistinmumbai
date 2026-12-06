// POST   /api/app/push-token { token, platform }  save this phone for alerts
// DELETE /api/app/push-token { token }            stop alerts on this phone
// Store app only (1 Dec 2026). The signed-in dentist (cookie on the site the
// app is showing) owns the token. A token moving to another dentist (shared
// phone, new login) is re-pointed.
// 6 Dec 2026: an active clinic team member (reception, associate) can save
// their phone too. It is stored on the owner's clinic with is_owner = false,
// so it gets the clinic's booking/change/review alerts but never the
// dentist's personal DentistIn India alerts (src/lib/fcm.ts).

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { APP_TOKEN_TABLE } from '@/lib/fcm'
import { dentistByEmail, staffByEmail } from '@/lib/appApi'

const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

async function body(request: NextRequest): Promise<{ token: string; platform: 'android' | 'ios' } | null> {
  try {
    const b = await request.json()
    const token = typeof b?.token === 'string' ? b.token.trim() : ''
    if (!token || token.length > 4096) return null
    return { token, platform: b?.platform === 'ios' ? 'ios' : 'android' }
  } catch { return null }
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const email = user.email.toLowerCase()
  const own = await dentistByEmail(admin, email)
  const staff = own ? null : await staffByEmail(admin, email)
  const dentistId = own?.id ?? (staff?.status === 'active' ? staff.dentistId : null)
  if (!dentistId) return NextResponse.json({ error: 'Dentist profile not found' }, { status: 404 })
  const b = await body(request)
  if (!b) return NextResponse.json({ error: 'Invalid token' }, { status: 400 })

  const row = { dentist_id: dentistId, token: b.token, platform: b.platform, last_seen_at: new Date().toISOString() }
  let { error } = await admin.from(APP_TOKEN_TABLE).upsert(
    { ...row, user_email: email, is_owner: !!own },
    { onConflict: 'token' },
  )
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    // dentist-app/4-run-in-supabase.sql not run yet: the dentist's own phone
    // saves as before; a team member's phone has to wait for it.
    if (!own) {
      console.error('[app/push-token] staff phone not saved: run dentist-app/4-run-in-supabase.sql')
      return NextResponse.json({ error: 'Alerts for clinic team phones are not switched on yet.' }, { status: 503 })
    }
    ;({ error } = await admin.from(APP_TOKEN_TABLE).upsert(row, { onConflict: 'token' }))
  }
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}

export async function DELETE(request: NextRequest) {
  const b = await body(request)
  if (!b) return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
  await admin.from(APP_TOKEN_TABLE).delete().eq('token', b.token)
  return NextResponse.json({ success: true })
}
