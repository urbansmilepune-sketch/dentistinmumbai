import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import AskButton from '@/components/national/contests/AskButton'
import Countdown from '@/components/national/contests/Countdown'
import RankCardShare from '@/components/national/contests/RankCardShare'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { ANNOUNCE_DAY, contestBoard, contestsEnabled, eligibilityOf, MAX_ASKS, MIN_FOLLOWERS, MIN_TRACK_ENTRIES } from '@/lib/contests'

export const dynamic = 'force-dynamic'

type SP = { type?: string; track?: string; city?: string }

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'DentistIn Contests: Case of the Month and Dental Photo of the Month | DentistIn India',
    description: 'Monthly contests for verified dentists in India. Most likes from verified dentists wins, in national, city, department, female, male and student lists.',
    alternates: { canonical: `${NATIONAL_ORIGIN}/contests` },
    robots: { index: false, follow: true },
  }
}

// /contests: My Contest Dashboard + leaderboard (mockup screens 3 and 5,
// 5 Dec 2026). National site only. Off until CONTESTS_ENABLED=true.
export default async function ContestsPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const viewer = await getViewerDentist()

  if (!contestsEnabled()) {
    return (
      <NationalShell badge="Contests">
        <main style={{ ...ui.page, maxWidth: 640 }}>
          <div style={{ ...ui.card, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={ui.pill('#EFF6FF', '#1D4ED8')}>Opening Soon</span>
            <h1 style={{ ...ui.h1, fontSize: 24 }}>DentistIn Contests</h1>
            <p style={ui.sub}>Case of the Month and Dental Photo of the Month, for verified dentists across India. Most likes from verified dentists wins.</p>
          </div>
        </main>
      </NationalShell>
    )
  }

  const db = adminDb()
  const [board, el] = await Promise.all([
    contestBoard({ type: sp.type, track: sp.track, city: sp.city, viewerId: viewer?.id || null }, db),
    viewer ? eligibilityOf(viewer.id, db) : Promise.resolve(null),
  ])
  if (!board.ready || !board.type || !board.contest) {
    return (
      <NationalShell badge="Contests">
        <main style={{ ...ui.page, maxWidth: 640 }}>
          <div style={ui.card}><p style={ui.sub}>Contests are being set up. Please check back soon.</p></div>
        </main>
      </NationalShell>
    )
  }
  const c = board.contest
  const href = (patch: Partial<SP>) => {
    const u = new URLSearchParams()
    const next = { type: board.type!.slug, track: board.track, city: sp.city, ...patch }
    for (const [k, v] of Object.entries(next)) if (v) u.set(k, v)
    return `/contests?${u.toString()}`
  }
  const trackName = board.tracks.find(t => t.key === board.track)?.label || 'All India'

  return (
    <NationalShell badge="Contests">
      <main style={{ ...ui.page, maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <h1 style={ui.h1}>DentistIn Contests</h1>
            <p style={ui.sub}>{board.type.name} · {c.label} · {c.likesOpen ? `${c.daysLeft} ${c.daysLeft === 1 ? 'day' : 'days'} left` : 'Results being checked'}</p>
          </div>
          {c.entriesOpen && (
            <Link href={viewer ? `/contests/enter?type=${board.type.slug}` : '/join?ref=CONTEST-WEB'} style={ui.btn}>
              {viewer ? 'Enter This Month' : 'Join Free To Enter'}
            </Link>
          )}
        </div>

 {board.countdown && <Countdown label={board.countdown.label} at={board.countdown.at} />}

        <nav aria-label="Contest" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {board.types.map(t => <Link key={t.slug} href={`/contests?type=${t.slug}`} style={ui.chip(t.slug === board.type!.slug)}>{t.name}</Link>)}
        </nav>

        {board.me && (
          <section aria-label="My place" style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10, borderColor: '#16A34A' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#475569' }}>
              <span>Your rank in {trackName}</span><span>{board.me.likes} verified likes</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>#{board.me.rank}</span>
              <span style={{ fontSize: 14, color: '#334155' }}>of {board.total} entries</span>
            </div>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#15803D' }}>
              {board.me.behind === null ? 'You are leading. Keep sharing.' : `${board.me.behind} ${board.me.behind === 1 ? 'like' : 'likes'} behind #${board.me.rank - 1}.`}
            </span>
            <RankCardShare entryId={board.me.entryId} track={board.track} rank={board.me.rank} trackLabel={trackName} />
            {c.likesOpen && <AskButton entryId={board.me.entryId} left={board.me.asksLeft} />}
          </section>
        )}

        {viewer && el && !el.canEnter && (
          <div style={{ ...ui.card, background: '#FFF8E6', borderColor: '#F1C76B', fontSize: 14, color: '#5B4300', lineHeight: 1.5 }}>{el.missing}</div>
        )}
        {viewer && el && el.canEnter && !el.prizeReady && (
          <section aria-label={`Race to ${MIN_FOLLOWERS}`} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8, background: '#F0F7FD', borderColor: '#D9EDFB' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}>
              <span>Race to {MIN_FOLLOWERS} Followers</span><span>{el.followers} / {MIN_FOLLOWERS}</span>
            </div>
            <div style={{ height: 8, background: '#E2E8F0', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, Math.round(el.followers / MIN_FOLLOWERS * 100))}%`, height: '100%', background: '#0B6FB8' }} />
            </div>
            <span style={{ fontSize: 14, color: '#334155', lineHeight: 1.5 }}>Enter now and collect likes. Reach {MIN_FOLLOWERS} followers before the month ends and your entry can win a prize.</span>
          </section>
        )}

        <nav aria-label="Lists" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {board.tracks.map(t => <Link key={t.key} href={href({ track: t.key })} style={{ ...ui.chip(t.key === board.track), flex: 'none' }}>{t.label}</Link>)}
        </nav>

        {board.excellence && (
          <Link href={`/contests/e/${board.excellence.entryId}`} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 4, textDecoration: 'none', color: '#0F1923', borderColor: '#C9A44C', background: '#FFFBEB' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#9A6700' }}>Clinical Excellence · picked by DentistIn</span>
            <span style={{ fontSize: 16, fontWeight: 800 }}>{board.excellence.title}</span>
            <span style={{ fontSize: 13, color: '#475569' }}>{board.excellence.name}{board.excellence.reason ? ` · ${board.excellence.reason}` : ''}</span>
          </Link>
        )}

        <section aria-label="Leaderboard" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {board.rows.length === 0 && <div style={ui.card}><p style={ui.sub}>No entries in this list yet. Be the first.</p></div>}
          {board.rows.map(r => (
            <Link key={r.entryId} href={r.href} style={{ ...ui.card, padding: 12, display: 'grid', gridTemplateColumns: '36px 56px minmax(0,1fr) 64px', gap: 10, alignItems: 'center', textDecoration: 'none', color: '#0F1923', ...(r.mine ? { borderColor: '#16A34A', borderWidth: 2, background: '#ECFDF3' } : {}) }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: r.rank <= 3 ? '#9A6700' : '#475569' }}>{r.rank}</span>
              {r.photo
                // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnails
                ? <img src={r.photo} alt="" width={56} height={56} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }} />
                : <span style={{ width: 56, height: 56, borderRadius: 8, background: '#E2E8F0' }} />}
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</span>
                <span style={{ fontSize: 13, color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.mine ? 'You' : r.name}{r.cityName ? ` · ${r.cityName}` : ''}{r.qualified ? '' : ` · Race to ${MIN_FOLLOWERS}`}</span>
              </span>
              <span style={{ textAlign: 'right' }}>
                <span style={{ display: 'block', fontSize: 16, fontWeight: 800 }}>{r.likes}</span>
                <span style={{ fontSize: 12, color: '#475569' }}>{r.gap === null ? 'Leader' : `-${r.gap}`}</span>
              </span>
            </Link>
          ))}
          <span style={{ fontSize: 13, color: '#475569' }}>
            Verified likes only · {board.total} {board.total === 1 ? 'entry' : 'entries'}
            {!board.awarded && ` · This list is awarded once it has ${MIN_TRACK_ENTRIES} entries`}
          </span>
        </section>

        <section style={{ ...ui.card, background: '#F0F7FD', borderColor: '#D9EDFB', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, lineHeight: 1.5, color: '#1E293B' }}>
          <h2 style={{ ...ui.h2, margin: 0 }}>How Winners Are Picked</h2>
          <span><b>Popular Winner:</b> no judges. Most likes from dentists with the verification badge wins. Students count too.</span>
          <span><b>Clinical Excellence:</b> picked by DentistIn for clinical result, clear records, clear write-up, teaching value and rules kept. Later a jury of dentists with 25+ cases and 500+ followers takes over; nobody judges their own entry.</span>
          <span>To enter: the verification badge. To win a prize: at least {MIN_FOLLOWERS} followers by the time likes close (Race to {MIN_FOLLOWERS}). The top entry that has reached {MIN_FOLLOWERS} wins.</span>
          <span>One like per dentist per entry. You can&apos;t like your own. A tie goes to the entry that got there first.</span>
          <span>Winners are announced on the {ANNOUNCE_DAY}nd of the next month at 8 PM India time, in the app and here.</span>
          <span>Only entries posted this month can win. Like spikes and accounts that only like each other are checked before results.</span>
          <span>Share your entry on your own WhatsApp as often as you like. Inside DentistIn you can ask up to {MAX_ASKS} colleagues per entry each month.</span>
          {board.type.reward_text && <span><b>Rewards.</b> {board.type.reward_text}</span>}
        </section>

        <p style={{ ...ui.sub, fontSize: 13 }}>Others see only name, city, entry and like count. Who liked, follower lists and contact details stay private.</p>
      </main>
    </NationalShell>
  )
}
