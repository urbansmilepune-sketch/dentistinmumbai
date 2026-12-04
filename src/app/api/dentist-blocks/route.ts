// GET    /api/dentist-blocks                 my blocked dentists (What Others See, 4 Dec 2026)
// POST   /api/dentist-blocks { dentistId }  block a dentist
// DELETE /api/dentist-blocks { dentistId }  unblock
// Store requirement (1 Dec 2026). A blocked dentist's cases, posts and
// comments are hidden from the blocker. Private: nobody is told.

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { drName } from '@/lib/dentistName'
import { cityNameOf } from '@/lib/national'

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function me(): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return null
  // Branch profiles can share one email: the oldest is the main profile.
  const { data } = await supabase.from('dentists').select('id').eq('email', user.email).order('created_at', { ascending: true }).limit(1)
  return (data?.[0]?.id as string) || null
}

async function target(request: NextRequest): Promise<string | null> {
  try {
    const body = await request.json()
    const id = typeof body?.dentistId === 'string' ? body.dentistId : ''
    return UUID.test(id) ? id : null
  } catch { return null }
}

export async function GET() {
  const blocker = await me()
  if (!blocker) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { data, error } = await admin.from('dentist_blocks')
    .select('blocked_id, created_at, dentist:blocked_id(name, slug, city)')
    .eq('blocker_id', blocker).order('created_at', { ascending: false }).limit(200)
  const rows = (error ? [] : (data || [])) as unknown as Array<{ blocked_id: string; dentist: { name?: string; slug?: string; city?: string } | null }>
  return NextResponse.json({
    blocked: rows.map(r => ({ id: r.blocked_id, name: drName(r.dentist?.name), slug: r.dentist?.slug || null, city: cityNameOf(r.dentist?.city ?? null) })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const blocker = await me()
  if (!blocker) return NextResponse.json({ error: 'Sign in to block' }, { status: 401 })
  const blocked = await target(request)
  if (!blocked) return NextResponse.json({ error: 'Invalid dentist' }, { status: 400 })
  if (blocked === blocker) return NextResponse.json({ error: 'You cannot block yourself' }, { status: 400 })

  const { error } = await admin.from('dentist_blocks')
    .upsert({ blocker_id: blocker, blocked_id: blocked }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
  if (error) return NextResponse.json({ error: 'Could not block. Please try again.' }, { status: 500 })
  // Blocking also stops following, both ways.
  await admin.from('dentist_follows').delete().eq('follower_id', blocker).eq('following_id', blocked)
  await admin.from('dentist_follows').delete().eq('follower_id', blocked).eq('following_id', blocker)
  return NextResponse.json({ success: true })
}

export async function DELETE(request: NextRequest) {
  const blocker = await me()
  if (!blocker) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const blocked = await target(request)
  if (!blocked) return NextResponse.json({ error: 'Invalid dentist' }, { status: 400 })
  const { error } = await admin.from('dentist_blocks').delete().eq('blocker_id', blocker).eq('blocked_id', blocked)
  if (error) return NextResponse.json({ error: 'Could not unblock. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
