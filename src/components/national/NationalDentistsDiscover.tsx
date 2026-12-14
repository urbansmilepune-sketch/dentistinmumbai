import Link from 'next/link'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import NationalShell from './NationalShell'
import { CITY_CONFIGS, type CitySlug, LIVE_CITY_CONFIGS } from '@/config/cities'
import { cleanName, drName } from '@/lib/dentistName'
import { OPEN_TO_WORK_TAG_STYLE, STUDENT_CITY, STUDENT_TAG_STYLE, isNoClinic, isStudent, studentLine } from '@/lib/student'
import { getViewerDentist } from '@/lib/national'
import { canSeeOpenToWork, otwViewer } from '@/lib/openToWorkPrivacy'
import CardFollow, { followingIdsOf } from './CardFollow'

// /dentists on dentistinindia.in — "Discover Dentists" national grid.
// Service-role read so the join across dentists + case counts +
// follower counts can complete in one round-trip. The filter chips are
// stateless links that just bounce the URL with the new query params.
//
// Sort options:
//   (none)         — Active (default, 14 Dec 2026): dentists who posted a
//                    case, post, comment or reply in the last 30 days first,
//                    then everyone with a published case, then the rest
//   ?sort=cases    — most published approved cases
//   ?sort=recent   — most recently joined
//   ?sort=alpha    — alphabetical by name
// "Most Followers" was dropped (14 Dec 2026): so far nearly every follow
// came from our own team accounts, so follower counts are hidden on cards
// until dentists really follow each other. Old ?sort=followers links fall
// back to Active.

const SPECIALIZATIONS = [
  'General Dentist',
  'Orthodontist',
  'Implantologist',
  'Endodontist',
  'Periodontist',
  'Oral Surgeon',
  'Pedodontist',
  'Prosthodontist',
  'Cosmetic Dentist',
]

const EXPERIENCE_BANDS: Array<{ slug: string; label: string; min: number; max: number }> = [
  { slug: 'any',   label: 'Any Experience', min: 0,  max: 999 },
  { slug: '0-3',   label: '0 – 3 years',     min: 0,  max: 3 },
  { slug: '4-9',   label: '4 – 9 years',     min: 4,  max: 9 },
  { slug: '10-19', label: '10 – 19 years',   min: 10, max: 19 },
  { slug: '20+',   label: '20+ years',       min: 20, max: 999 },
]

const SORT_OPTIONS = [
  { slug: 'active',    label: 'Active' },
  { slug: 'cases',     label: 'Most Cases' },
  { slug: 'recent',    label: 'Recently Joined' },
  { slug: 'alpha',     label: 'Alphabetical' },
] as const

type SortKey = (typeof SORT_OPTIONS)[number]['slug']

interface DentistCard {
  id: string
  slug: string
  name: string
  city: CitySlug | null
  clinic_name: string | null
  qualifications: string | null
  experience_years: number | null
  profile_photo: string | null
  is_verified: boolean | null
  case_count: number
  /** Latest case, post, comment or reply in the last 30 days. */
  last_active: number | null
  student: boolean
  student_line: string
  open_to_work: boolean
  no_clinic: boolean
}

interface Props {
  searchParams: { city?: string; spec?: string; exp?: string; q?: string; sort?: string; follow?: string; work?: string }
}

export default async function NationalDentistsDiscover({ searchParams }: Props) {
  // ?city=students lists dental students only (3 Dec 2026); every other
  // view leaves them out.
  const studentsOnly = searchParams.city === 'students'
  // ?work=1: dentists who are Open to Work (3 Dec 2026). Private since
  // 4 Dec 2026 (src/lib/openToWorkPrivacy.ts): only signed-in dentists with a
  // clinic can see the tag or use the filter.
  const viewerRow = await getViewerDentist()
  const otw = await otwViewer(createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!), viewerRow?.id)
  const canFilterWork = !!otw?.clinicOwner
  const workOnly = canFilterWork && searchParams.work === '1'
  const cityFilter = typeof searchParams.city === 'string' && Object.prototype.hasOwnProperty.call(CITY_CONFIGS, searchParams.city) ? (searchParams.city as CitySlug) : null
  const specFilter = typeof searchParams.spec === 'string' && SPECIALIZATIONS.includes(searchParams.spec) ? searchParams.spec : null
  const expBand    = EXPERIENCE_BANDS.find(b => b.slug === searchParams.exp) || EXPERIENCE_BANDS[0]
  const keyword    = typeof searchParams.q === 'string' ? searchParams.q.trim().slice(0, 120) : ''
  const sortKey: SortKey = (SORT_OPTIONS.find(s => s.slug === searchParams.sort)?.slug as SortKey) || 'active'

  const admin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  // Fetch all is_active dentists with filters applied at the DB level.
  // We don't paginate yet — the network is small enough that the full
  // list fits in one round-trip; once we cross ~1k active dentists
  // we'll add ?page= cursors.
  let q = admin.from('dentists')
    .select('id, slug, name, city, clinic_name, qualifications, specialties, experience_years, profile_photo, is_verified, created_at, account_type, student_course, student_branch, college, study_year, open_to_work, email, open_to_work_visibility, open_to_work_hide_current')
    .eq('is_active', true)
    .limit(2000)
  if (cityFilter)   q = q.eq('city', cityFilter)
  else if (studentsOnly) q = q.eq('city', STUDENT_CITY)
  else q = q.neq('city', STUDENT_CITY)
  if (workOnly) q = q.eq('open_to_work', true).neq('open_to_work_visibility', 'hidden')
  if (specFilter)   q = q.contains('specialties', [specFilter])
  if (expBand.slug !== 'any') q = q.gte('experience_years', expBand.min).lte('experience_years', expBand.max)
  if (keyword) {
    const safe = keyword.replace(/[%,()]/g, ' ').trim()
    if (safe) q = q.or(`name.ilike.%${safe}%,clinic_name.ilike.%${safe}%`)
  }
  const { data: dentRows } = await q

  const ids = (dentRows || []).map(d => (d as any).id as string)

  // Published case counts, plus who did something in the last 30 days
  // (a case, a post, a comment or a reply). Aggregated here because
  // Supabase doesn't expose group-by counts directly. The activity reads
  // are global and small (30 days), then matched to the listed ids.
  const caseCounts = new Map<string, number>()
  const lastActive = new Map<string, number>()
  if (ids.length) {
    const since = new Date(Date.now() - ACTIVE_DAYS * DAY_MS).toISOString()
    const [{ data: cases }, ...activity] = await Promise.all([
      admin.from('cases').select('dentist_id').in('dentist_id', ids).eq('status', 'approved'),
      admin.from('cases').select('dentist_id, created_at').gte('created_at', since).limit(5000),
      admin.from('network_posts').select('dentist_id, created_at').eq('status', 'live').gte('created_at', since).limit(5000),
      admin.from('case_comments').select('dentist_id, created_at').gte('created_at', since).limit(5000),
      admin.from('network_post_replies').select('dentist_id, created_at').gte('created_at', since).limit(5000),
    ])
    for (const c of (cases || []) as Array<{ dentist_id: string }>) {
      caseCounts.set(c.dentist_id, (caseCounts.get(c.dentist_id) || 0) + 1)
    }
    for (const res of activity) {
      if (res.error) { console.error('[dentists] activity read failed', res.error); continue }
      for (const r of (res.data || []) as Array<{ dentist_id: string | null; created_at: string }>) {
        if (!r.dentist_id) continue
        const t = new Date(r.created_at).getTime()
        if (t > (lastActive.get(r.dentist_id) || 0)) lastActive.set(r.dentist_id, t)
      }
    }
  }

  let cards: DentistCard[] = (dentRows || []).map((d: any) => ({
    id: d.id,
    slug: d.slug,
    name: d.name,
    city: d.city,
    clinic_name: d.clinic_name,
    qualifications: d.qualifications,
    experience_years: d.experience_years,
    profile_photo: d.profile_photo,
    is_verified: d.is_verified,
    case_count: caseCounts.get(d.id) || 0,
    last_active: lastActive.get(d.id) ?? null,
    student: isStudent(d),
    student_line: isStudent(d) ? studentLine(d) : '',
    open_to_work: !isStudent(d) && canSeeOpenToWork(d, otw),
    no_clinic: isNoClinic(d),
  }))

  // Sort JS-side because case_count / last_active are derived. For
  // 'recent' and 'alpha' we sort against the row fields we already have.
  const createdAtById = new Map<string, string>()
  for (const d of (dentRows || []) as Array<{ id: string; created_at: string }>) createdAtById.set(d.id, d.created_at)
  if (sortKey === 'active') {
    cards.sort((a, b) => (b.last_active || 0) - (a.last_active || 0) || b.case_count - a.case_count || a.name.localeCompare(b.name))
  } else if (sortKey === 'cases') {
    cards.sort((a, b) => b.case_count - a.case_count || a.name.localeCompare(b.name))
  } else if (sortKey === 'recent') {
    cards.sort((a, b) => {
      const at = new Date(createdAtById.get(a.id) || 0).getTime()
      const bt = new Date(createdAtById.get(b.id) || 0).getTime()
      return bt - at
    })
  } else {
    cards.sort((a, b) => a.name.localeCompare(b.name))
  }

  // Follow buttons: who is looking, and whom they already follow.
  const viewer = viewerRow
  const followingIds = await followingIdsOf(admin, viewer?.id ?? null, cards.map(c => c.id))
  const followSlug = typeof searchParams.follow === 'string' ? searchParams.follow : ''

  function buildHref(opts: { city?: string | null; spec?: string | null; exp?: string | null; q?: string | null; sort?: string | null; work?: boolean }) {
    const u = new URLSearchParams()
    const finalCity = opts.city !== undefined ? opts.city : (studentsOnly ? 'students' : cityFilter)
    const finalSpec = opts.spec !== undefined ? opts.spec : specFilter
    const finalExp  = opts.exp  !== undefined ? opts.exp  : (expBand.slug === 'any' ? null : expBand.slug)
    const finalQ    = opts.q    !== undefined ? opts.q    : (keyword || null)
    const finalSort = opts.sort !== undefined ? opts.sort : (sortKey === 'active' ? null : sortKey)
    if (finalCity) u.set('city', finalCity)
    if (finalSpec) u.set('spec', finalSpec)
    if (finalExp)  u.set('exp', finalExp)
    if (finalQ)    u.set('q', finalQ)
    if (finalSort) u.set('sort', finalSort)
    if (opts.work !== undefined ? opts.work : workOnly) u.set('work', '1')
    const qs = u.toString()
    return qs ? `/dentists?${qs}` : '/dentists'
  }

  // Active view groups (14 Dec 2026 mockup GL8bjdfy7aw9RwMUTZPyAF).
  const sharingCount = cards.filter(c => c.case_count > 0).length
  const activeCards = cards.filter(c => c.last_active)
  const sharedCards = cards.filter(c => !c.last_active && c.case_count > 0)
  const restCards = cards.filter(c => !c.last_active && c.case_count === 0)

  const grid = (list: DentistCard[]) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
      {list.map(d => {
        const cityCfg = d.city ? (CITY_CONFIGS as any)[d.city] : null
        const initials = d.name.split(' ').map(p => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
        return (
          <div key={d.id} style={{ position: 'relative', display: 'flex' }}>
          <Link href={`/professional/${d.slug}`} style={{ flex: 1, minWidth: 0, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 18, paddingBottom: 18 + 32 + 12, textDecoration: 'none', color: '#0F1923', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ flexShrink: 0, width: 52, height: 52, borderRadius: '50%', background: '#EFF6FF', color: '#1D4ED8', fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              {d.profile_photo ? <img src={d.profile_photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 14, lineHeight: 1.3 }}>{d.student ? cleanName(d.name) : drName(d.name)}</span>
                {d.student && <span style={STUDENT_TAG_STYLE}>Student</span>}
                {d.open_to_work && <span style={OPEN_TO_WORK_TAG_STYLE}>Open to Work</span>}
                {d.is_verified && !d.student && <span style={{ fontSize: 10, padding: '1px 6px', background: '#DCFCE7', color: '#166534', borderRadius: 999, fontWeight: 700 }}>✓</span>}
              </div>
              {d.student ? (
                <div style={{ fontSize: 11, color: '#64748B' }}>{d.student_line}</div>
              ) : (<>
              {d.qualifications && <div style={{ fontSize: 11, color: '#64748B' }}>{d.qualifications}</div>}
              <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>
                {cityCfg?.cityName || (d.no_clinic ? 'No clinic yet' : '—')}{typeof d.experience_years === 'number' && d.experience_years > 0 ? ` · ${d.experience_years}y` : ''}
              </div>
              </>)}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8, fontSize: 11, color: '#475569' }}>
                <span><strong style={{ color: '#0F1923' }}>{d.case_count}</strong> case{d.case_count === 1 ? '' : 's'}</span>
                {d.last_active && <span style={{ color: '#B45309', fontWeight: 600 }}>{activeLabel(d.last_active)}</span>}
              </div>
            </div>
          </Link>
          <CardFollow slug={d.slug} isMe={viewer?.id === d.id} signedIn={!!viewer} following={followingIds.has(d.id)} autoFollow={!!followSlug && followSlug === d.slug} pos={{ bottom: 18, left: 18 + 52 + 12 }} />
          </div>
        )
      })}
    </div>
  )

  return (
    <NationalShell badge="Dentists">
      <section style={{ padding: '40px 20px 16px', background: 'linear-gradient(180deg, #F8FAFC 0%, #fff 100%)' }}>
        <div style={{ maxWidth: 920, margin: '0 auto', textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 36, lineHeight: 1.15, color: '#0F1923', marginBottom: 10 }}>
            Discover Dentists
          </h1>
          <p style={{ fontSize: 15, color: '#475569', lineHeight: 1.55 }}>
            Dentists from {LIVE_CITY_CONFIGS.length} cities across India. The ones sharing cases and helping colleagues come first.
          </p>
        </div>
      </section>

      <section style={{ padding: '16px 20px 8px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <form method="get" action="/dentists" style={{ display: 'flex', gap: 8 }}>
            <input
              type="search" name="q" defaultValue={keyword}
              placeholder="Search by name or clinic…"
              style={{ flex: 1, minWidth: 0, padding: '10px 14px', minHeight: 40, borderRadius: 8, border: '1.5px solid #E2E8F0', fontSize: 14, fontFamily: 'var(--font-body)', outline: 'none', background: '#fff', color: '#0F1923' }}
            />
            {/* Preserve existing filters across keyword searches */}
            {cityFilter && <input type="hidden" name="city" value={cityFilter} />}
            {specFilter && <input type="hidden" name="spec" value={specFilter} />}
            {expBand.slug !== 'any' && <input type="hidden" name="exp" value={expBand.slug} />}
            {sortKey !== 'active' && <input type="hidden" name="sort" value={sortKey} />}
            <button type="submit" style={{ padding: '10px 18px', minHeight: 40, background: '#1D4ED8', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Search</button>
          </form>

          <FilterRow label="City">
            <Pill href={buildHref({ city: null })} active={!cityFilter && !studentsOnly}>All Cities</Pill>
            {(Object.entries(CITY_CONFIGS) as Array<[CitySlug, { cityName: string; catchAll?: boolean }]>)
              .map(([slug, cfg]) => [slug, cfg.catchAll ? 'Other Towns' : cfg.cityName] as const)
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([slug, label]) => (
                <Pill key={slug} href={buildHref({ city: slug })} active={cityFilter === slug}>{label}</Pill>
              ))}
            <Pill href={buildHref({ city: 'students' })} active={studentsOnly}>Students</Pill>
          </FilterRow>
          {canFilterWork && <FilterRow label="Jobs">
            <Pill href={buildHref({ work: false })} active={!workOnly}>Everyone</Pill>
            <Pill href={buildHref({ work: true })} active={workOnly}>Open to Work</Pill>
          </FilterRow>}
          <FilterRow label="Specialty">
            <Pill href={buildHref({ spec: null })} active={!specFilter}>All</Pill>
            {SPECIALIZATIONS.map(s => (
              <Pill key={s} href={buildHref({ spec: s })} active={specFilter === s}>{s}</Pill>
            ))}
          </FilterRow>
          <FilterRow label="Experience">
            {EXPERIENCE_BANDS.map(b => (
              <Pill key={b.slug} href={buildHref({ exp: b.slug === 'any' ? null : b.slug })} active={(expBand.slug === b.slug)}>{b.label}</Pill>
            ))}
          </FilterRow>
          <FilterRow label="Sort">
            {SORT_OPTIONS.map(s => (
              <Pill key={s.slug} href={buildHref({ sort: s.slug === 'active' ? null : s.slug })} active={sortKey === s.slug}>{s.label}</Pill>
            ))}
          </FilterRow>
        </div>
      </section>

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 20px 64px' }}>
        <div style={{ fontSize: 13, color: '#475569', marginBottom: 12 }}>
          {sharingCount > 0 && <><strong style={{ color: '#0F1923' }}>{sharingCount} sharing case{sharingCount === 1 ? '' : 's'}</strong> · </>}{cards.length} listed
        </div>
        {cards.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 48, textAlign: 'center', color: '#64748B' }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>🦷</div>
            <p style={{ fontSize: 15, fontWeight: 600, color: '#0F1923', marginBottom: 6 }}>No dentists match these filters.</p>
            <p style={{ fontSize: 13 }}><Link href="/dentists" style={{ color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>Clear Filters →</Link></p>
          </div>
        ) : sortKey === 'active' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
            {activeCards.length > 0 && <Group title="Active This Month" count={activeCards.length}>{grid(activeCards)}</Group>}
            {sharedCards.length > 0 && <Group title="Shared Cases Before" count={sharedCards.length}>{grid(sharedCards)}</Group>}
            {restCards.length > 0 && (
              <Group title={activeCards.length || sharedCards.length ? 'Everyone Else' : 'Dentists'} count={restCards.length} note="Listed on dentistIN, no case shared yet.">
                <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
                  {restCards.map(d => {
                    const cityCfg = d.city ? (CITY_CONFIGS as any)[d.city] : null
                    return (
                      <Link key={d.id} href={`/professional/${d.slug}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, minHeight: 48, padding: '0 14px', borderBottom: '1px solid #F1F5F9', textDecoration: 'none', color: '#0F1923', fontSize: 14 }}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.student ? cleanName(d.name) : drName(d.name)}</span>
                        <span style={{ flexShrink: 0, fontSize: 12.5, color: '#64748B' }}>{d.student ? 'Student' : (cityCfg?.cityName || (d.no_clinic ? 'No clinic yet' : ''))}</span>
                      </Link>
                    )
                  })}
                </div>
              </Group>
            )}
            <div style={{ background: '#FFF4EB', border: '1px solid #F8D3B5', borderRadius: 14, padding: 18, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#0F172A' }}>Want to be in Active This Month?</div>
              <div style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.45 }}>Share one case or answer a colleague. It takes about 2 minutes.</div>
              <Link href={viewer ? '/cases/new' : '/for-dentists/login?next=/cases/new'} style={{ minHeight: 44, padding: '0 18px', borderRadius: 10, background: '#EF8232', color: '#fff', fontWeight: 800, fontSize: 14, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Post a Case</Link>
            </div>
          </div>
        ) : grid(cards)}
      </main>
    </NationalShell>
  )
}

const ACTIVE_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

function activeLabel(t: number): string {
  const days = Math.floor((Date.now() - t) / DAY_MS)
  if (days < 1) return 'Active today'
  if (days < 2) return 'Active yesterday'
  if (days < 14) return `Active ${days} days ago`
  return 'Active this month'
}

function Group({ title, count, note, children }: { title: string; count: number; note?: string; children: React.ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 17, fontWeight: 800, color: '#0F1923' }}>{title}</h2>
        <span style={{ fontSize: 13, color: '#475569' }}>{count} dentist{count === 1 ? '' : 's'}</span>
      </div>
      {note && <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>{note}</p>}
      {children}
    </section>
  )
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: '#94A3B8', letterSpacing: '0.06em', textTransform: 'uppercase', marginRight: 6 }}>{label}</span>
      {children}
    </div>
  )
}

function Pill({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} style={{
      padding: '6px 12px', minHeight: 30,
      borderRadius: 999,
      fontSize: 12, fontWeight: 600,
      background: active ? '#1D4ED8' : '#fff',
      color: active ? '#fff' : '#475569',
      border: `1px solid ${active ? '#1D4ED8' : '#E2E8F0'}`,
      textDecoration: 'none',
      display: 'inline-flex', alignItems: 'center',
    }}>{children}</Link>
  )
}
