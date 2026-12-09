// POST /api/admin/cases — admin moderation actions for clinical cases.
// Two action shapes supported:
//   { case_id, action: 'approve' }
//   { case_id, action: 'reject', reason }
//   { case_id, action: 'send_back', reason }   (1 Dec 2026: unpublish and
//      ask the dentist for new photos; in-app notice + phone alert, WhatsApp
//      only when CASE_SENDBACK_WHATSAPP_ENABLED=true after Meta approval)
// And for case reports:
//   { report_id, action: 'resolve' | 'dismiss' }
//
// Always writes via the service role because cases / case_reports RLS
// is intentionally restrictive (no admin role in JWT). Caller identity
// is validated against admin_users by email — same gate the admin
// dashboard already uses.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { casePath } from '@/lib/caseSlug'
import { cleanName } from '@/lib/dentistName'
import { notifyNetwork } from '@/lib/push'
import { sendCaseNewPhotosWhatsApp, whatsAppEnabled } from '@/lib/whatsapp'

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

async function assertAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return false
  const { data: row } = await admin
    .from('admin_users').select('id').ilike('email', user.email).maybeSingle()
  return !!row
}

export async function POST(request: NextRequest) {
  if (!(await assertAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let payload: any
  try { payload = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  // ── Case approve / reject ────────────────────────────────────────────
  if (payload.case_id && (payload.action === 'approve' || payload.action === 'reject')) {
    const caseId = String(payload.case_id)
    const update: Record<string, unknown> = payload.action === 'approve'
      ? { status: 'approved', rejected_reason: null }
      : { status: 'rejected', rejected_reason: typeof payload.reason === 'string' ? payload.reason.slice(0, 1000) : null }
    // Approving (again) clears the "sent back" flag. Before the privacy SQL
    // runs that column doesn't exist, so fall back to the plain update.
    let { error } = await admin.from('cases').update({ ...update, sent_back_at: null }).eq('id', caseId)
    if (error && /sent_back_at/.test(error.message)) ({ error } = await admin.from('cases').update(update).eq('id', caseId))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // ── Remove just the video link (9 Dec 2026) ──────────────────────────
  if (payload.case_id && payload.action === 'remove_video') {
    const { error } = await admin.from('cases').update({ video_url: null }).eq('id', String(payload.case_id))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // ── Send back for new photos ─────────────────────────────────────────
  // Hides the case from everyone but its author (status 'rejected') and
  // flags it as sent back, so the author sees "New photos needed" with a
  // Replace photos button. Nothing is deleted.
  if (payload.case_id && payload.action === 'send_back') {
    const caseId = String(payload.case_id)
    const reason = typeof payload.reason === 'string' ? payload.reason.trim().slice(0, 500) : ''
    if (!reason) return NextResponse.json({ error: 'Add a reason for the dentist' }, { status: 400 })
    const { data: c, error } = await admin
      .from('cases')
      .update({ status: 'rejected', rejected_reason: reason, sent_back_at: new Date().toISOString() })
      .eq('id', caseId)
      .select('id, title, dentist_id, dentists!dentist_id(name, phone, whatsapp, city)')
      .maybeSingle()
    if (error) {
      const hint = /sent_back_at/.test(error.message) ? 'Run case-photo-privacy/2-run-in-supabase.sql first.' : error.message
      return NextResponse.json({ error: hint }, { status: 500 })
    }
    if (!c) return NextResponse.json({ error: 'Case not found' }, { status: 404 })
    const d = (c as any).dentists || {}
    const link = `${NATIONAL_ORIGIN}${casePath({ id: c.id, title: c.title, city: d.city })}`
    let whatsapp: 'off' | 'sent' | 'failed' | 'no_phone' = 'off'
    after(async () => {
      await notifyNetwork(c.dentist_id as string, {
        title: 'New photos needed',
        body: `Your case "${c.title}" is hidden until you replace the photos.`,
        url: casePath({ id: c.id, title: c.title, city: d.city }),
        tag: `case-sent-back-${c.id}`,
      })
    })
    if (process.env.CASE_SENDBACK_WHATSAPP_ENABLED === 'true' && whatsAppEnabled()) {
      const phone = d.whatsapp || d.phone
      if (!phone) whatsapp = 'no_phone'
      else {
        const res = await sendCaseNewPhotosWhatsApp({
          dentistPhone: phone,
          firstName: cleanName(d.name).split(' ')[0] || 'Doctor',
          caseTitle: String(c.title).slice(0, 80),
          reason: reason.slice(0, 200),
          link,
        })
        whatsapp = res.success ? 'sent' : 'failed'
      }
    }
    return NextResponse.json({ success: true, whatsapp })
  }

  // ── Comment reports (1 Dec 2026): resolve / dismiss, or remove the
  //    comment (which also closes every open report on it). ─────────────
  if (payload.comment_report_id && ['resolve', 'dismiss', 'remove'].includes(payload.action)) {
    const reportId = String(payload.comment_report_id)
    if (payload.action === 'remove') {
      const { data: rep } = await admin.from('case_comment_reports').select('comment_id').eq('id', reportId).maybeSingle()
      if (!rep) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
      const { data: cm } = await admin.from('case_comments').select('case_id').eq('id', rep.comment_id).maybeSingle()
      // Mark first: deleting the comment cascades its reports away.
      await admin.from('case_comment_reports').update({ status: 'resolved' }).eq('comment_id', rep.comment_id)
      const { error } = await admin.from('case_comments').delete().eq('id', rep.comment_id)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      if (cm?.case_id) {
        const { count } = await admin.from('case_comments').select('id', { count: 'exact', head: true }).eq('case_id', cm.case_id)
        await admin.from('cases').update({ comment_count: count ?? 0 }).eq('id', cm.case_id)
      }
      return NextResponse.json({ success: true })
    }
    const { error } = await admin.from('case_comment_reports')
      .update({ status: payload.action === 'resolve' ? 'resolved' : 'dismissed' }).eq('id', reportId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // ── Account deletion request done (clinic side closed) ───────────────
  if (payload.deletion_id && payload.action === 'deletion_done') {
    const { error } = await admin.from('account_deletion_requests')
      .update({ status: 'done', completed_at: new Date().toISOString() }).eq('id', String(payload.deletion_id))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // ── Report resolve / dismiss ─────────────────────────────────────────
  if (payload.report_id && (payload.action === 'resolve' || payload.action === 'dismiss')) {
    const reportId = String(payload.report_id)
    const { error } = await admin
      .from('case_reports')
      .update({ status: payload.action === 'resolve' ? 'resolved' : 'dismissed' })
      .eq('id', reportId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
