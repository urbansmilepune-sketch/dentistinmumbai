// GET  /api/me/privacy  the signed-in dentist's What Others See switches
// POST /api/me/privacy  save one change: { key, on } or { message: 'all'|'follow'|'none' }
// (4 Dec 2026, src/lib/networkPrivacy.ts). Works for the website (cookie
// session) and the app (Bearer token), like /api/me/open-to-work.
import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { appDentist } from '@/lib/appApi'
import { PRIVACY_SWITCHES, readPrivacy, type PrivacySwitch } from '@/lib/networkPrivacy'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

async function signedIn(request: NextRequest) {
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  let email: string | null = null
  const fromApp = await appDentist(request, db)
  if (fromApp) email = fromApp.email
  else {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    email = user?.email?.toLowerCase() || null
  }
  if (!email) return { db, me: null }
  const { data: rows } = await db.from('dentists').select('id, slug, account_type, network_privacy')
    .eq('email', email).order('created_at', { ascending: true }).limit(1)
  return { db, me: (rows?.[0] as { id: string; slug: string; account_type?: string; network_privacy?: unknown } | undefined) || null }
}

export async function GET(request: NextRequest) {
  const { me } = await signedIn(request)
  if (!me) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  return NextResponse.json({ privacy: readPrivacy(me.network_privacy), slug: me.slug, student: me.account_type === 'student' }, { headers: NO_STORE })
}

export async function POST(request: NextRequest) {
  const { db, me } = await signedIn(request)
  if (!me) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const body = await request.json().catch(() => null) as { key?: unknown; on?: unknown; message?: unknown } | null
  const next = readPrivacy(me.network_privacy)
  if (body && typeof body.key === 'string' && (PRIVACY_SWITCHES as readonly string[]).includes(body.key) && typeof body.on === 'boolean') {
    next[body.key as PrivacySwitch] = body.on
  } else if (body && (body.message === 'all' || body.message === 'follow' || body.message === 'none')) {
    next.message = body.message
  } else {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const { error } = await db.from('dentists').update({ network_privacy: next }).eq('id', me.id)
  if (error) {
    console.error('[privacy] update failed', me.id, error.message)
    return NextResponse.json({ error: 'Could not save right now. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ success: true, privacy: next })
}
