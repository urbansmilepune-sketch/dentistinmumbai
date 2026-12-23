import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import { SPECIALTIES, getSpecialty } from '@/lib/dentalSpecialties'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, getViewerDentist, isNationalRequest, cityNameOf, EVENT_KIND_LABEL, ui } from '@/lib/national'
import EventActions from './EventActions'
import { isFeaturedNow } from '@/lib/eventFeatured'
import { isInternational, placeLabel } from '@/lib/eventCountries'
import RecommendButton from '@/components/national/recommend/RecommendButton'
import { RecSummaryLine } from '@/components/national/recommend/RecViews'
import { CONNECTIONS, USED_HOW, recommendGate, followingSet, groupByItem, loadRecsFor, recommendationsReady, summarise } from '@/lib/recommendations'

export const dynamic = 'force-dynamic'

// Search titles use the words dentists type ("dental conferences", "CDE",
// "dental courses"); GSC 23 Dec 2026 showed "dental events", "dentist
// seminar" and "upcoming dental events in india". The Courses tab is its
// own page for Google; place/topic filters point back to their tab.
function seasonYear(): number {
  const d = new Date()
  return d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams
  const courses = sp.k === 'course'
  const y = seasonYear()
  const title = courses
    ? `Dental Courses for Dentists in India ${y}: Implant, Endo, Aligner Hands-on | DentistIn India`
    : `Dental Conferences, CDE Programs and Seminars in India ${y} | DentistIn India`
  const description = courses
    ? 'Hands-on dental courses and certificate programs for dentists across India: implants, endodontics, aligners, lasers and more, with dates, fees and organisers. Free to list.'
    : 'Upcoming dental conferences, CDE programs, seminars, study clubs and dental exhibitions across India, plus the big international dental meetings. Dates, fees and organisers in one calendar.'
  const url = `${NATIONAL_ORIGIN}/events${courses ? '?k=course' : ''}`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Dentist In India', type: 'website' },
  }
}

// /events — the network's events and courses calendar. Events are listed
// by organisers or dentists through /events/new, or found by the monthly
// auto-search, and go live once the team approves them (status = 'approved').
// Tabs: Events (everything but courses) and Courses (?k=course). Paid
// Featured listings get a gold badge, and the ones for the whole country or
// the viewer's city are pinned in a Featured strip on top. Auto-found
// listings credit and link the organiser's page.

type SP = { w?: string; t?: string; k?: string; e?: string }

export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const where = sp.w === 'online' || sp.w === 'near' || sp.w === 'india' || sp.w === 'intl' ? sp.w : 'all'
  const topic = SPECIALTIES.some(s => s.slug === sp.t) ? sp.t! : null
  const tab = sp.k === 'course' ? 'course' : 'event'
  const viewer = await getViewerDentist()

  const db = adminDb()
  const today = new Date().toISOString().slice(0, 10)
  let q = db.from('events').select('*').eq('status', 'approved').or(`starts_on.gte.${today},ends_on.gte.${today}`).order('starts_on').limit(100)
  if (where === 'online') q = q.eq('is_online', true)
  if (where === 'near' && viewer?.city) q = q.eq('city', viewer.city)
  if (topic) q = q.eq('topic', topic)
  q = tab === 'course' ? q.eq('kind', 'course') : q.neq('kind', 'course')
  const { data, error } = await q
  // India / International filter in code, so the page still works before
  // the country column exists (rows without it count as India).
  const all = ((error ? [] : data || []) as Array<Record<string, any>>)
    .filter(e => where === 'india' ? !isInternational(e) && !e.is_online : where === 'intl' ? isInternational(e) : true)
  const featuredIds = new Set(all.filter(e => isFeaturedNow(e, today)).map(e => e.id as string))
  const pinned = all.filter(e => featuredIds.has(e.id) && (e.feature_all_india || (viewer?.city && (e.feature_cities || []).includes(viewer.city))))
  const pinnedIds = new Set(pinned.map(e => e.id as string))
  const events = all.filter(e => !pinnedIds.has(e.id))
  const { count: courseCount } = await db.from('events').select('id', { count: 'exact', head: true }).eq('status', 'approved').eq('kind', 'course').or(`starts_on.gte.${today},ends_on.gte.${today}`)
  const { count: eventCount } = await db.from('events').select('id', { count: 'exact', head: true }).eq('status', 'approved').neq('kind', 'course').or(`starts_on.gte.${today},ends_on.gte.${today}`)

  const ids = all.map(e => e.id)
  const goingCount = new Map<string, number>()
  const mine = new Map<string, { going: boolean; remind: boolean }>()
  if (ids.length) {
    const { data: interest } = await db.from('event_interest').select('event_id, dentist_id, going, remind').in('event_id', ids)
    for (const r of (interest || []) as Array<{ event_id: string; dentist_id: string; going: boolean; remind: boolean }>) {
      if (r.going) goingCount.set(r.event_id, (goingCount.get(r.event_id) || 0) + 1)
      if (viewer && r.dentist_id === viewer.id) mine.set(r.event_id, { going: r.going, remind: r.remind })
    }
  }

  // Dentist recommendations (3 Dec 2026). Hidden until the SQL has run.
  const recsReady = await recommendationsReady(db)
  const recsByItem = groupByItem(recsReady ? await loadRecsFor('event', ids, db) : [])
  const follows = await followingSet(viewer?.id ?? null, db)
  const gate = await recommendGate(viewer?.id, db)

  const link = (patch: Partial<SP>) => {
    const next = { ...sp, ...patch }
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(next)) if (v && v !== 'all' && k !== 'e' && !(k === 'k' && v === 'event')) p.set(k, v as string)
    const s = p.toString()
    return `/events${s ? '?' + s : ''}`
  }

  // Group by month for scanning.
  const groups = new Map<string, typeof events>()
  for (const e of events) {
    const key = new Date(e.starts_on + 'T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    groups.set(key, [...(groups.get(key) || []), e])
  }

  const card = (e: Record<string, any>) => {
    const start = new Date(e.starts_on + 'T00:00:00')
    const spec = getSpecialty(e.topic)
    const n = goingCount.get(e.id) || 0
    const featured = featuredIds.has(e.id)
    const highlighted = sp.e === e.id
    const fromSearch = e.source === 'search'
    const rs = recsReady ? summarise(recsByItem.get(e.id) || [], viewer?.id ?? null, follows) : null
    const safeLink = typeof e.link === 'string' && /^https?:\/\//.test(e.link) ? e.link : null
    let sourceHost: string | null = null
    try { sourceHost = fromSearch && (e.source_url || safeLink) ? new URL(e.source_url || safeLink).hostname.replace(/^www\./, '') : null } catch { sourceHost = null }
    return (
      <article key={e.id} id={`ev-${e.id}`} style={{ ...ui.card, display: 'flex', gap: 12, scrollMarginTop: 80, ...(featured ? { border: '2px solid #F59E0B' } : {}), ...(highlighted ? { boxShadow: '0 0 0 3px #93C5FD' } : {}) }}>
        <div style={{ width: 56, flexShrink: 0, borderRadius: 10, background: featured ? '#FEF3C7' : '#EFF6FF', color: featured ? '#92400E' : '#1D4ED8', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '8px 0', alignSelf: 'flex-start' }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{start.getDate()}</div>
          <div style={{ fontSize: 11, fontWeight: 700 }}>{start.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</div>
        </div>
        <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {featured && <span style={{ ...ui.pill('#F59E0B', '#1F1300'), fontSize: 11, padding: '2px 8px' }}>Featured</span>}
            <span style={{ ...ui.pill('#FEF3C7', '#92400E'), fontSize: 11, padding: '2px 8px' }}>{EVENT_KIND_LABEL[e.kind] || 'Event'}</span>
            {isInternational(e) && <span style={{ ...ui.pill('#F5F3FF', '#5B21B6'), fontSize: 11, padding: '2px 8px' }}>International</span>}
            {e.gives_certificate && <span style={{ ...ui.pill('#ECFDF5', '#065F46'), fontSize: 11, padding: '2px 8px' }}>Certificate</span>}
            {spec && <span style={{ ...ui.pill(spec.bg, spec.color), fontSize: 11, padding: '2px 8px' }}>{spec.label}</span>}
          </div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{e.title}</div>
          <div style={{ fontSize: 13, color: '#475569' }}>
            {placeLabel(e, cityNameOf)}{e.is_online && isInternational(e) ? ` · from ${e.country}` : ''}
            {e.ends_on && e.ends_on !== e.starts_on ? ` · until ${new Date(e.ends_on + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}
            {e.fee_text ? ` · ${e.fee_text}` : ''}
          </div>
          {e.organiser && <div style={{ fontSize: 13, color: '#475569' }}>By {e.organiser}</div>}
          {e.description && <p style={{ fontSize: 13, color: '#334155', lineHeight: 1.5, margin: 0 }}>{e.description}</p>}
          {n > 0 && <div style={{ fontSize: 12, fontWeight: 700, color: '#047857' }}>{n} DentistIn dentist{n === 1 ? '' : 's'} going</div>}
          {fromSearch && sourceHost && (
            <div style={{ fontSize: 12, color: '#475569', background: '#F8FAFC', border: '1px dashed #CBD5E1', borderRadius: 8, padding: 8, lineHeight: 1.5 }}>
              Details from <a href={e.source_url || safeLink} target="_blank" rel="noopener nofollow" style={{ color: '#1D4ED8' }}>{sourceHost}</a>. Check dates and fees there before you register. Is this your event? <Link href="/events/new" style={{ color: '#1D4ED8' }}>List It Yourself</Link>
            </div>
          )}
          {rs && <RecSummaryLine s={rs} />}
          <EventActions eventId={e.id} signedIn={!!viewer} initial={mine.get(e.id) || { going: false, remind: false }} link={safeLink} />
          {rs && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <RecommendButton itemType="event" itemId={e.id} itemTitle={e.title} noun={e.kind === 'course' ? 'course' : 'event'}
                gate={gate} mine={rs.mine ? { usedHow: rs.mine.usedHow, reason: rs.mine.reason, connection: rs.mine.connection } : null}
                usedOptions={USED_HOW.event} connections={CONNECTIONS} next={`/events${tab === 'course' ? '?k=course' : ''}`} compact />
            </div>
          )}
        </div>
      </article>
    )
  }

  // Event structured data so upcoming listings can show in Google's event
  // results. Only facts already shown on the card.
  const eventLd = all.length ? {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: all.slice(0, 50).map((e, i) => {
      const safe = typeof e.link === 'string' && /^https?:\/\//.test(e.link) ? e.link : undefined
      const place = placeLabel(e, cityNameOf)
      return {
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': e.kind === 'course' ? 'EducationEvent' : 'Event',
          name: String(e.title || '').slice(0, 150),
          startDate: e.starts_on,
          ...(e.ends_on ? { endDate: e.ends_on } : {}),
          eventStatus: 'https://schema.org/EventScheduled',
          eventAttendanceMode: e.is_online ? 'https://schema.org/OnlineEventAttendanceMode' : 'https://schema.org/OfflineEventAttendanceMode',
          location: e.is_online
            ? { '@type': 'VirtualLocation', url: safe || `${NATIONAL_ORIGIN}/events` }
            : { '@type': 'Place', name: place || 'India', address: { '@type': 'PostalAddress', addressLocality: place || undefined, addressCountry: isInternational(e) ? (e.country || undefined) : 'IN' } },
          ...(e.description ? { description: String(e.description).slice(0, 300) } : {}),
          ...(e.organiser ? { organizer: { '@type': 'Organization', name: e.organiser, ...(safe ? { url: safe } : {}) } } : {}),
          url: `${NATIONAL_ORIGIN}/events${e.kind === 'course' ? '?k=course&' : '?'}e=${e.id}`,
        },
      }
    }),
  } : null

  return (
    <NationalShell>
      {eventLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(eventLd).replace(/</g, '\\u003c') }} />}
      <main style={ui.page}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <div>
            <h1 style={ui.h1}>{tab === 'course' ? 'Dental Courses for Dentists' : 'Dental Conferences and CDE Programs'}</h1>
            <p style={ui.sub}>Conferences, CDE programs, seminars and hands-on courses for dentists across India, plus the big international dental meetings.</p>
          </div>
          <Link href={tab === 'course' ? '/events/new?k=course' : '/events/new'} style={ui.btn}>+ Add Your Event or Course</Link>
        </div>

        <div style={{ display: 'flex', background: '#E2E8F0', borderRadius: 10, padding: 3, marginBottom: 14, maxWidth: 420 }}>
          {(['event', 'course'] as const).map(k => (
            <Link key={k} href={link({ k })} style={{ flex: 1, textAlign: 'center', padding: '10px 0', borderRadius: 8, fontSize: 14, textDecoration: 'none', fontWeight: tab === k ? 700 : 600, background: tab === k ? '#fff' : 'transparent', color: tab === k ? '#0F1923' : '#475569' }}>
              {k === 'event' ? `Events${eventCount ? ` (${eventCount})` : ''}` : `Courses${courseCount ? ` (${courseCount})` : ''}`}
            </Link>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <Link href={link({ w: 'all' })} style={ui.chip(where === 'all')}>All</Link>
          <Link href={link({ w: 'india' })} style={ui.chip(where === 'india')}>India</Link>
          <Link href={link({ w: 'intl' })} style={ui.chip(where === 'intl')}>International</Link>
          {viewer?.city && <Link href={link({ w: 'near' })} style={ui.chip(where === 'near')}>Near me ({cityNameOf(viewer.city)})</Link>}
          <Link href={link({ w: 'online' })} style={ui.chip(where === 'online')}>Online</Link>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          <Link href={link({ t: undefined })} style={ui.chip(!topic)}>All Topics</Link>
          {SPECIALTIES.map(s => <Link key={s.slug} href={link({ t: s.slug })} style={ui.chip(topic === s.slug)}>{s.label}</Link>)}
        </div>

        {pinned.length > 0 && (
          <section style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 10px' }}>Featured</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
              {pinned.map(e => card(e))}
            </div>
          </section>
        )}

        {events.length === 0 && pinned.length === 0 ? (
          <div style={{ ...ui.card, borderStyle: 'dashed', textAlign: 'center', padding: 32 }}>
            <p style={{ ...ui.sub, marginBottom: 14 }}>{tab === 'course' ? 'No upcoming courses here yet. Teaching one? List it free.' : 'No upcoming events here yet. Running one? List it free.'}</p>
            <Link href={tab === 'course' ? '/events/new?k=course' : '/events/new'} style={ui.btn}>{tab === 'course' ? 'List a Course' : 'List an Event'}</Link>
          </div>
        ) : (
          Array.from(groups.entries()).map(([month, list]) => (
            <section key={month} style={{ marginBottom: 24 }}>
              <h2 style={{ fontSize: 13, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 10px' }}>{month}</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                {list.map(e => card(e))}
              </div>
            </section>
          ))
        )}
      </main>
    </NationalShell>
  )
}
