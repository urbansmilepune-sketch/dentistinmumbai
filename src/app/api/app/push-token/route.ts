// POST   /api/app/push-token { token, platform }  save this phone for alerts
// DELETE /api/app/push-token { token }            stop alerts on this phone
// Store app only (1 Dec 2026). The signed-in dentist (cookie on the site the
// app is showing) owns the token. A token moving to another dentist (shared
// phone, new login) is re-pointed.

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { APP_TOKEN_TABLE } from '@/lib/fcm'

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
  const { data: dentist } = await admin.from('dentists').select('id').eq('email', user.email).maybeSingle()
  if (!dentist) return NextResponse.json({ error: 'Dentist profile not found' }, { status: 404 })
  const b = await body(request)
  if (!b) return NextResponse.json({ error: 'Invalid token' }, { status: 400 })

  const { error } = await admin.from(APP_TOKEN_TABLE).upsert(
    { dentist_id: dentist.id, token: b.token, platform: b.platform, last_seen_at: new Date().toISOString() },
    { onConflict: 'token' },
  )
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}

export async function DELETE(request: NextRequest) {
  const b = await body(request)
  if (!b) return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
  await admin.from(APP_TOKEN_TABLE).delete().eq('token', b.token)
  return NextResponse.json({ success: true })
}
