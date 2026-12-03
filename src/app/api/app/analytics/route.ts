// GET /api/app/analytics  (React Native app, Dec 2026)
// How the public profile is doing: views and patient taps (all time and the
// last 7 days by day), appointments and reviews. Same numbers as the
// dashboard's Analytics page.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

const EVENTS = ['profile_view', 'whatsapp_click', 'call_click', 'booking_click'] as const
type Ev = typeof EVENTS[number]

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const count = (q: PromiseLike<{ count: number | null }>) => q.then(r => r.count || 0)
  const [d, total, pending, completed, reviews, events] = await Promise.all([
    db.from('dentists').select('profile_views, whatsapp_clicks, call_clicks, booking_clicks').eq('id', me.id).maybeSingle(),
    count(db.from('appointments').select('*', { count: 'exact', head: true }).eq('dentist_id', me.id)),
    count(db.from('appointments').select('*', { count: 'exact', head: true }).eq('dentist_id', me.id).eq('status', 'pending')),
    count(db.from('appointments').select('*', { count: 'exact', head: true }).eq('dentist_id', me.id).eq('status', 'completed')),
    count(db.from('reviews').select('*', { count: 'exact', head: true }).eq('dentist_id', me.id).eq('status', 'approved')),
    db.from('analytics_events').select('event_type, created_at').eq('dentist_id', me.id).gte('created_at', since).limit(10000),
  ])
  const days: Array<{ date: string } & Record<Ev, number>> = []
  for (let i = 6; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    days.push({ date, profile_view: 0, whatsapp_click: 0, call_click: 0, booking_click: 0 })
  }
  for (const e of events.data || []) {
    const day = days.find(x => x.date === String(e.created_at).slice(0, 10))
    if (day && (EVENTS as readonly string[]).includes(e.event_type)) day[e.event_type as Ev]++
  }
  const row = (d.data || {}) as Record<string, unknown>
  return NextResponse.json({
    totals: {
      views: Number(row.profile_views || 0), whatsapp: Number(row.whatsapp_clicks || 0),
      calls: Number(row.call_clicks || 0), bookings: Number(row.booking_clicks || 0),
      appointments: total, pending, completed, reviews,
    },
    days,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
