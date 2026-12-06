import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { guardRequest } from '@/lib/apiGuards'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: NextRequest) {
  // These events feed the counters dentists see ("Patient Actions",
  // views, clicks), so stop one visitor from inflating them. A real patient
  // browsing several profiles stays far below this. Over the limit we answer
  // 200 and record nothing, so the page never shows an error.
  const limited = guardRequest(request, 'analytics-track', { max: 60, windowMs: 10 * 60 * 1000 })
  if (limited) {
    if (limited.status === 403) return limited
    return NextResponse.json({ success: true, skipped: true })
  }

  try {
    const forwarded = request.headers.get('x-forwarded-for')
    const ip = forwarded ? forwarded.split(',')[0].trim() : null

    const { dentist_id, event_type } = await request.json()
    // event_type: 'profile_view' | 'whatsapp_click' | 'call_click' | 'booking_click' | 'case_share' | 'profile_share' | 'invite_share' | 'google_book_visit'
    // profile_share and invite_share (Nov 2026 growth work) are attributed to
    // the profile owner / the inviting dentist; no counter column.
    // google_book_visit = booking page opened from the dentist's Google
    // listing (link carries ?src=google). No counter column; the dashboard
    // counts the rows.
    // case_share is attributed to the case's *author* — the sharer can be
    // anyone, but the signal we care about is "this dentist's work got
    // amplified". No per-channel counter on the dentists table yet, so
    // the increment_counter step below skips it.

    if (!dentist_id || !event_type) {
      return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
    }

    // ask_share (1 Dec 2026): an Ask DentistIn answer card shared, attributed to the sharer.
    // brief_done (6 Dec 2026): the dentist finished their daily 2-minute brief.
    // year_share: they shared their Year in Review card.
    // milestone_share (6 Dec 2026): they shared a milestone status card.
    const validEvents = ['profile_view', 'whatsapp_click', 'call_click', 'booking_click', 'case_share', 'profile_share', 'invite_share', 'google_book_visit', 'ask_share', 'brief_done', 'year_share', 'milestone_share']
    if (!validEvents.includes(event_type)) {
      return NextResponse.json({ error: 'Invalid event type' }, { status: 400 })
    }

    // Insert event log
    await supabase.from('analytics_events').insert({
      dentist_id, event_type, ip,
      created_at: new Date().toISOString(),
    })

    // Update dentist counters
    const counterField: Record<string, string> = {
      profile_view: 'profile_views',
      whatsapp_click: 'whatsapp_clicks',
      call_click: 'call_clicks',
      booking_click: 'booking_clicks',
    }

    const field = counterField[event_type]
    if (field) {
      await supabase.rpc('increment_counter', { dentist_id, field_name: field })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
