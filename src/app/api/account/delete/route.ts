// POST /api/account/delete { confirm: 'DELETE', reason? }
// "Delete my account" (store requirement, 1 Dec 2026). Google Play and the
// App Store both need account deletion inside the app and on the web.
//
// What happens straight away:
//   - a row in account_deletion_requests (recorded FIRST, so nothing is
//     removed unless the request is on file)
//   - the dentist's network content goes: cases (with photos, comments and
//     reports on them), their comments on other cases, posts and replies,
//     likes, saves, follows both ways, blocks
//   - the admin is emailed
// The caller then signs out (client side, see DeleteAccountForm).
//
// What waits for the team (within 7 days, said on the page): the clinic
// side. Patient records are clinical records the clinic must keep, so the
// dentist is offered an export before the clinic account and login close.

import { NextRequest, NextResponse, after } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { sendAccountDeletionAdminAlert } from '@/lib/email'

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Please sign in first' }, { status: 401 })

  let payload: any
  try { payload = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  if (String(payload?.confirm || '').trim().toUpperCase() !== 'DELETE') {
    return NextResponse.json({ error: 'Type DELETE to confirm' }, { status: 400 })
  }
  const reason = typeof payload?.reason === 'string' ? payload.reason.trim().slice(0, 1000) : ''

  const { data: dentist } = await admin.from('dentists').select('id, name, email, city').eq('email', user.email).maybeSingle()
  const dentistId = (dentist?.id as string) || null

  const { error: reqErr } = await admin.from('account_deletion_requests').insert({
    dentist_id: dentistId, email: user.email, dentist_name: dentist?.name || null, reason: reason || null,
  })
  if (reqErr) return NextResponse.json({ error: 'Could not record your request. Please try again or write to us.' }, { status: 500 })

  if (dentistId) {
    // Their comments on other dentists' cases: remember which cases, so the
    // comment counts can be fixed after.
    const { data: myComments } = await admin.from('case_comments').select('case_id').eq('dentist_id', dentistId).limit(5000)
    const touched = Array.from(new Set((myComments || []).map((c: { case_id: string }) => c.case_id)))
    const { data: myLikes } = await admin.from('case_likes').select('case_id').eq('dentist_id', dentistId).limit(5000)
    const liked = Array.from(new Set((myLikes || []).map((c: { case_id: string }) => c.case_id)))

    // Each step on its own: a table that doesn't exist yet must not stop the rest.
    const steps: Array<PromiseLike<unknown>> = [
      admin.from('case_comments').delete().eq('dentist_id', dentistId),
      admin.from('case_likes').delete().eq('dentist_id', dentistId),
      admin.from('case_saves').delete().eq('dentist_id', dentistId),
      admin.from('dentist_follows').delete().eq('follower_id', dentistId),
      admin.from('dentist_follows').delete().eq('following_id', dentistId),
      admin.from('network_post_replies').delete().eq('dentist_id', dentistId),
      admin.from('dentist_blocks').delete().eq('blocker_id', dentistId),
      admin.from('dentist_blocks').delete().eq('blocked_id', dentistId),
      // Communities (6 Dec 2026): their replies, votes, reports and memberships.
      admin.from('community_replies').delete().eq('dentist_id', dentistId),
      admin.from('community_poll_votes').delete().eq('dentist_id', dentistId),
      admin.from('community_reports').delete().eq('reporter_id', dentistId),
      admin.from('community_members').delete().eq('dentist_id', dentistId),
    ]
    await Promise.allSettled(steps)
    await Promise.allSettled([
      admin.from('network_posts').delete().eq('dentist_id', dentistId),
      admin.from('community_posts').delete().eq('dentist_id', dentistId),
      admin.from('cases').delete().eq('dentist_id', dentistId),
    ])

    for (const caseId of touched) {
      const { count } = await admin.from('case_comments').select('id', { count: 'exact', head: true }).eq('case_id', caseId)
      await admin.from('cases').update({ comment_count: count ?? 0 }).eq('id', caseId)
    }
    for (const caseId of liked) {
      const { count } = await admin.from('case_likes').select('id', { count: 'exact', head: true }).eq('case_id', caseId)
      await admin.from('cases').update({ like_count: count ?? 0 }).eq('id', caseId)
    }
  }

  after(async () => {
    try {
      await sendAccountDeletionAdminAlert({ name: (dentist?.name as string) || '', email: user.email!, reason, city: (dentist?.city as string) || null })
    } catch (e) { console.error('[account/delete] admin email failed', e) }
  })

  return NextResponse.json({ success: true })
}
