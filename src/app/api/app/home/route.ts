// GET /api/app/home  (React Native app, Dec 2026)
// Everything the app's Home tab shows, in one call: the same data as the
// signed-in dentist home on dentistinindia.in (profile, community feed,
// clinic counts) plus today's next patient for the Today card.

import { NextRequest, NextResponse } from 'next/server'
import { after } from 'next/server'
import { loadDentistHome } from '@/lib/dentistHome'
import { touchNetworkSeen } from '@/lib/networkAlerts'
import { appMember, fail, serviceDb } from '@/lib/appApi'
import { normaliseSlot } from '@/lib/clinicSlots'
import { messagesEnabled, unreadCount } from '@/lib/dentistMessages'
import { contestsEnabled } from '@/lib/contests'
import { loadAppHomeEvents } from '@/lib/appHomeEvents'
import { pollCounts, viewerPostState } from '@/lib/postExtras'
import { appPlatform, recordAppActivity } from '@/lib/appActivity'
import { homeJobs, jobsEnabled } from '@/lib/jobs'
import { loadDaily, mdsEnabled } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

const IST = 'Asia/Kolkata'
const CLOSED = new Set(['completed', 'cancelled', 'no_show'])

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appMember(request, db)
  if (!me) return fail('Please sign in again.', 401)

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const nowHm = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())

  // Private messages (3 Dec 2026): dentists only, not the clinic team.
  const messagesOn = messagesEnabled() && !me.role
  const [home, apptRes, unpaidRes, alertsRes, messagesUnread] = await Promise.all([
    loadDentistHome(me.id),
    db.from('appointments').select('id, patient_id, patient_name, time_slot, status, treatments(name)')
      .eq('dentist_id', me.id).eq('appt_date', today).order('time_slot', { ascending: true }),
    db.from('invoices').select('total').eq('dentist_id', me.id).in('payment_status', ['pending', 'overdue']),
    me.role
      ? Promise.resolve({ count: 0, error: null })
      : db.from('network_alerts').select('id', { count: 'exact', head: true }).eq('recipient_id', me.id).is('seen_at', null),
    messagesOn ? unreadCount(me.id, db).catch(() => 0) : Promise.resolve(0),
  ])
  if (!home) return fail('Dentist profile not found.', 404)

  type Appt = { id: string; patient_id: string | null; patient_name: string | null; time_slot: string | null; status: string; treatments: { name: string | null } | { name: string | null }[] | null }
  // Times are stored as "14:00" or "2:00 PM": compare them as 24-hour HH:MM.
  const todayList = ((apptRes.data ?? []) as Appt[]).sort((a, b) => normaliseSlot(a.time_slot).localeCompare(normaliseSlot(b.time_slot)))
  const open = todayList.filter(a => !CLOSED.has(a.status))
  // "Next" is the first open appointment that starts later today, or one that
  // started in the last 30 minutes (the patient may still be in the chair).
  // A morning appointment never marked done no longer shows as "Next" in the
  // evening (7 Dec 2026).
  const [nh, nm] = nowHm.split(':').map(Number)
  const graceMin = Math.max(0, nh * 60 + nm - 30)
  const graceHm = `${String(Math.floor(graceMin / 60)).padStart(2, '0')}:${String(graceMin % 60).padStart(2, '0')}`
  const next = open.find(a => { const s = normaliseSlot(a.time_slot); return !!s && s >= graceHm }) || null
  const treatmentOf = (a: Appt) => (Array.isArray(a.treatments) ? a.treatments[0]?.name : a.treatments?.name) ?? null
  const unpaidAmount = ((unpaidRes.data ?? []) as { total: number | null }[]).reduce((s, r) => s + Number(r.total || 0), 0)

  // Which feed cases this dentist already liked or saved, so the app's
  // hearts and bookmarks show the right state and work in place.
  // A receptionist or associate signed in to the owner's clinic (phase 5):
  // the clinic part only. Cases, the feed and the owner's network belong to
  // the dentist, not the team.
  const staff = me.role ? { role: me.role, name: me.staffName || '' } : null
  const caseIds = staff ? [] : home.feed.filter(it => it.type === 'case').map(it => it.id)
  const [likedRes, savedRes] = caseIds.length
    ? await Promise.all([
      db.from('case_likes').select('case_id').eq('dentist_id', me.id).in('case_id', caseIds),
      db.from('case_saves').select('case_id').eq('dentist_id', me.id).in('case_id', caseIds),
    ])
    : [{ data: [] }, { data: [] }]
  const likedIds = new Set(((likedRes.data || []) as { case_id: string }[]).map(r => r.case_id))
  const savedIds = new Set(((savedRes.data || []) as { case_id: string }[]).map(r => r.case_id))
  // App Home v2 (3 Dec 2026): poll counts, the dentist's vote and likes on
  // posts, and the events and courses block. Older app builds ignore them.
  const pollIds = staff ? [] : home.feed.filter(it => it.type === 'post' && it.poll).map(it => it.id)
  const postIds = staff ? [] : home.feed.filter(it => it.type === 'post').map(it => it.id)
  const [counts, postState, events, jobs, mds] = staff
    ? [new Map<string, number[]>(), { votes: new Map<string, number>(), liked: new Set<string>() }, [], null, null]
    : await Promise.all([
      pollCounts(db, pollIds),
      viewerPostState(db, me.id, postIds),
      loadAppHomeEvents(db, { id: me.id, city: home.me.citySlug }, home.followingIds).catch(() => []),
      // Jobs card + Jobs tab (10 Dec 2026). Older app builds ignore it.
      homeJobs(me.id, home.me.citySlug, db).catch(() => null),
      // Daily MDS Question card (12 Dec 2026). Older app builds ignore it.
      mdsEnabled() ? loadDaily(me.id, db).catch(() => null) : Promise.resolve(null),
    ])
  // Older app builds (before PR #116) can't draw recommendation cards.
  const appBuild = Number(request.headers.get('x-dentistin-app-build') || 0)
  const feed = staff ? [] : home.feed.filter(it => it.type !== 'rec' || appBuild >= 2).map(it => {
    if (it.type === 'case') return { ...it, liked: likedIds.has(it.id), saved: savedIds.has(it.id), mine: it.author.id === me.id }
    if (it.type === 'post') {
      const c = it.poll ? (counts.get(it.id) || [0, 0, 0, 0]).slice(0, it.poll.length) : null
      return { ...it, pollCounts: c, myVote: postState.votes.has(it.id) ? postState.votes.get(it.id)! : null, liked: postState.liked.has(it.id), mine: it.author.id === me.id }
    }
    return it
  })

  if (!staff) after(() => touchNetworkSeen(me.id))
  // Week-12 tracking (6 Dec 2026): the day the dentist opened the app, and
  // their install date the first time. Every app build loads Home on open.
  if (!staff) after(() => recordAppActivity(db, me.id, { open: true, platform: appPlatform(request.headers.get('x-dentistin-app-platform')) }))
  return NextResponse.json({
    ...home,
    ...(staff ? { suggestions: [], followingIds: [] } : {}),
    staff,
    feed,
    events,
    // Red count on the app's bell: unseen DentistIn alerts (0 if the table is missing).
    alertsUnseen: alertsRes.error ? 0 : (alertsRes.count ?? 0),
    // Chat icon on the app's Home bar: unread chats + waiting requests.
    messagesOn,
    messagesUnread,
    // DentistIn Contests (5 Dec 2026): when on, Contests replaces Grow in the app's bottom bar.
    contestsOn: contestsEnabled() && !me.role,
    // Dentist jobs (10 Dec 2026): Jobs in the bottom bar and a Jobs card on Home.
    jobsOn: jobsEnabled() && !me.role,
    jobs,
    mds: mds && mds.sees ? {
      subjectLabel: mds.items.filter(i => i.kind === 'daily').map(i => i.question.subjectLabel).join(' and ') || null,
      // Old builds read answered/right; new builds read done/total/weeklyOpen.
      answered: !!mds.answered,
      right: !!mds.answered?.right,
      done: mds.items.filter(i => i.kind === 'daily' && i.answered).length,
      total: mds.items.filter(i => i.kind === 'daily').length,
      weeklyOpen: mds.items.some(i => i.kind === 'weekly' && !i.answered),
      streak: mds.streak.current,
    } : null,
    today: {
      date: today,
      total: todayList.filter(a => a.status !== 'cancelled').length,
      done: todayList.filter(a => a.status === 'completed').length,
      unpaidAmount,
      next: next ? { id: next.id, patientId: next.patient_id, patientName: next.patient_name || 'Patient', time: next.time_slot, treatment: treatmentOf(next), status: next.status } : null,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
