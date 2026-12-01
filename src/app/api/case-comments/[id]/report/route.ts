// POST /api/case-comments/[id]/report — report one comment in a case
// discussion (store requirement, 1 Dec 2026). Same rules as case reports:
// signed-in dentists only, service-role write, admin sees it under
// Admin > Clinical Cases > Open reports.

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Sign in to report a comment' }, { status: 401 })

  const { data: dentist } = await supabase.from('dentists').select('id').eq('email', user.email).single()
  if (!dentist) return NextResponse.json({ error: 'Dentist profile not found' }, { status: 404 })

  let payload: any
  try { payload = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  const reason = typeof payload?.reason === 'string' ? payload.reason.trim().slice(0, 1000) : ''
  if (!reason) return NextResponse.json({ error: 'Please say what is wrong' }, { status: 400 })

  const { data: row } = await admin.from('case_comments').select('id').eq('id', id).maybeSingle()
  if (!row) return NextResponse.json({ error: 'Comment not found' }, { status: 404 })

  const { error } = await admin.from('case_comment_reports')
    .insert({ comment_id: id, reporter_dentist_id: dentist.id, reason })
  if (error) return NextResponse.json({ error: 'Could not send the report. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
