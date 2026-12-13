import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import AskButton from '@/components/national/contests/AskButton'
import Countdown from '@/components/national/contests/Countdown'
import RankCardShare from '@/components/national/contests/RankCardShare'
import Trophy from '@/components/national/contests/Trophy'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { ANNOUNCE_DAY, contestBoard, contestsEnabled, eligibilityOf, entryOpenness, MAX_ASKS, MAX_ENTRIES_PER_CONTEST, MIN_FOLLOWERS, MIN_FOLLOWERS_STUDENT, MIN_TRACK_ENTRIES, MIN_WEEK_ENTRIES } from '@/lib/contests'
import { getOrCreateInviteCode } from '@/lib/invites'

export const dynamic = 'force-dynamic'

type SP = { type?: string; track?: string; city?: string; view?: string }

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { absolute: 'DentistIn Contests: Case of the Month and Dental Photo of the Month | DentistIn India' },
    description: 'Monthly contests for verified dentists in India. Most likes from verified dentists wins, in national, city, department, female, male and student lists.',
    alternates: { canonical: `${NATIONAL_ORIGIN}/contests` },
    robots: { index: false, follow: true },
  }
}

// /contests: stage band, how it works, podium + leaderboard, prizes, invite,
// folded rules (redesign approved by Ashish 7 Dec 2026, mockup
// XRGqDyazrJtuBZFFqfT6zm). National site only. Off until CONTESTS_ENABLED=true.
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
  const [board, el, inviteCode] = await Promise.all([
    contestBoard({ type: sp.type, track: sp.track, city: sp.city, view: sp.view, viewerId: viewer?.id || null }, db),
    viewer ? eligibilityOf(viewer.id, db) : Promise.resolve(null),
    viewer ? getOrCreateInviteCode(viewer.id).catch(() => null) : Promise.resolve(null),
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
  const type = board.type
  // Weekly challenge (9 Dec 2026, mockup 4CPPop7jQqfzh9H7DZqTpQ): same
  // contests and lists, a This Week board next to This Month.
  const wk = board.week
  const entry = entryOpenness(c)
  const canEnter = wk ? entry.open : c.entriesOpen
  const href = (patch: Partial<SP>) => {
    const u = new URLSearchParams()
    const next = { type: type.slug, track: board.track, city: sp.city, view: wk ? 'week' : undefined, ...patch }
    for (const [k, v] of Object.entries(next)) if (v) u.set(k, v)
    return `/contests?${u.toString()}`
  }
  const need = el?.minFollowers ?? MIN_FOLLOWERS
  const trackName = board.tracks.find(t => t.key === board.track)?.label || 'All India'
  const isCase = type.slug === 'case-of-the-month'
  const enterHref = viewer ? `/contests/enter?type=${type.slug}` : '/join?ref=CONTEST-WEB'
  const enterLabel = viewer ? (wk ? 'Enter This Week' : isCase ? 'Enter Your Case' : 'Enter Your Photo') : 'Join Free To Enter'
  const dateIn = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...opts })
  const closeDay = dateIn(c.entries_close_at, { day: 'numeric', month: 'short' })
  const likesDay = dateIn(c.likes_close_at, { day: 'numeric', month: 'short' })
  const announceDay = dateIn(c.announceAt, { day: 'numeric', month: 'short' })
  // daysLeft counts to likes closing; entries close a few days earlier.
  const daysToEnter = Math.max(0, c.daysLeft - Math.floor((new Date(c.likes_close_at).getTime() - new Date(c.entries_close_at).getTime()) / 86_400_000))
  const inviteLink = inviteCode ? `${NATIONAL_ORIGIN}/invite/${inviteCode}` : `${NATIONAL_ORIGIN}/join?ref=CONTEST-INVITE`
  const inviteText = `Hi, I've entered DentistIn's ${type.name} for dentists across India. Join free, get verified and you can like my ${isCase ? 'case' : 'photo'} and enter yours:\n${inviteLink}`
  const waHref = `https://wa.me/?text=${encodeURIComponent(inviteText)}`
  const podium = [board.rows[1], board.rows[0], board.rows[2]]
  const block = [
    { place: 2, h: 80, bg: 'linear-gradient(#B9C6D3,#8EA0B2)' },
    { place: 1, h: 110, bg: 'linear-gradient(#E9B53A,#C98E12)' },
    { place: 3, h: 62, bg: 'linear-gradient(#D8975C,#B26F37)' },
  ]
  const initials = (n: string) => n.replace(/^Dr\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase()

  return (
    <NationalShell badge="Contests">
      <style>{CSS}</style>
      <section className="ct-stage">
        <div className="ct-wrap ct-stagegrid">
          <div>
            {board.weeklyOn && (
              <nav aria-label="Week or month" className="ct-seg">
                <Link href={`/contests?type=${type.slug}&view=week`} className={wk ? 'on' : ''} aria-current={wk ? 'page' : undefined}>This Week</Link>
                <Link href={`/contests?type=${type.slug}`} className={wk ? '' : 'on'} aria-current={wk ? undefined : 'page'}>This Month</Link>
              </nav>
            )}
            <nav aria-label="Contest" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
              {board.types.map(t => <Link key={t.slug} href={`/contests?type=${t.slug}${wk ? '&view=week' : ''}`} className={`ct-tab${t.slug === type.slug ? ' on' : ''}`}>{wk ? t.name.replace(/of the Month/i, 'of the Week') : t.name}</Link>)}
            </nav>
            <div style={{ color: '#F6D27A', fontWeight: 700, fontSize: 15 }}>{wk ? `Weekly Challenge · ${wk.label}` : c.label} · All India</div>
            <h1 className="ct-h1">{wk ? wk.name : type.name}</h1>
            {wk ? (
              <p style={{ fontSize: 17, color: '#DBE8F6', maxWidth: '34em', margin: '0 0 18px', lineHeight: 1.55 }}>
                {isCase ? 'Post a case this week.' : 'Post a dental photo this week.'} No follower minimum.{' '}
                <b style={{ color: '#fff' }}>Most likes from verified dentists by Sunday 8 PM wins Week&apos;s Best.</b>
                {' '}Your entry stays in {type.name} too, with the same likes.
              </p>
            ) : (
              <p style={{ fontSize: 17, color: '#DBE8F6', maxWidth: '34em', margin: '0 0 18px', lineHeight: 1.55 }}>
                {isCase ? 'Post your best case.' : 'Post your best dental photo.'} Dentists across India like it.{' '}
                <b style={{ color: '#fff' }}>Most likes from verified dentists wins.</b>
                {type.reward_text ? ` ${type.reward_text}` : ''}
              </p>
            )}
            {board.countdown && <Countdown stage label={board.countdown.label} at={board.countdown.at} />}
            <p style={{ fontSize: 14, color: '#C4D6EA', margin: '8px 0 18px' }}>
              {wk
                ? `Week's Best picked Sunday 8 PM, India time · needs ${MIN_WEEK_ENTRIES}+ entries${entry.weekOnly ? ` · ${c.label} entries closed, new entries count for this week only` : ''}`
                : c.entriesOpen ? `Entries close ${closeDay} · likes close ${likesDay} · winners live ${announceDay}, 8 PM` : `Entries closed · winners live ${announceDay}, 8 PM`}
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingBottom: 28 }}>
              {canEnter && <Link href={enterHref} className="ct-btn ct-gold">{enterLabel}</Link>}
              {viewer
                ? <a href={waHref} target="_blank" rel="noopener noreferrer" className="ct-btn ct-ghost">Invite A Colleague</a>
                : <Link href="/login?next=/contests" className="ct-btn ct-ghost">Log In</Link>}
            </div>
          </div>
          <div className="ct-trophy"><Trophy month={wk ? wk.label : c.label} /></div>
        </div>
      </section>

      <main className="ct-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 40 }}>
        <section aria-labelledby="ct-how" style={{ paddingTop: 32 }}>
          <h2 id="ct-how" className="ct-h2">How It Works</h2>
          <p className="ct-lead">Three steps. No judges for the Popular Winner, only likes from verified dentists.</p>
          {wk ? (
            <div className="ct-3">
              <div className="ct-step"><span className="ct-num">1</span><div><h3>Post this week</h3><p>{isCase ? 'Enter a case you posted this month.' : 'Enter a dental photo.'} Entries made Monday to Sunday 8 PM count for this week.</p></div></div>
              <div className="ct-step"><span className="ct-num">2</span><div><h3>Collect likes</h3><p>Only likes from verified dentists given this week count. No follower minimum for the week.</p></div></div>
              <div className="ct-step"><span className="ct-num">3</span><div><h3>Week&apos;s Best, Sunday 8 PM</h3><p>A Week&apos;s Best badge on your profile and 7 days on everyone&apos;s Home. Your entry stays in {type.name}.</p></div></div>
            </div>
          ) : (
          <div className="ct-3">
            <div className="ct-step">
              <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><rect width="56" height="56" rx="14" fill="#E6F1FB" /><rect x="14" y="12" width="28" height="34" rx="4" fill="#1877F2" /><path d="M20 22h16M20 29h16M20 36h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></svg>
              <div><h3>1. {isCase ? 'Post a case' : 'Post a photo'}</h3><p>{isCase ? 'Any case you posted this month, with before and after photos.' : 'Any dental photo you took this month.'} Up to {MAX_ENTRIES_PER_CONTEST} entries.</p></div>
            </div>
            <div className="ct-step">
              <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><rect width="56" height="56" rx="14" fill="#FDF1D6" /><path d="M28 42s-13-8-13-17a7 7 0 0 1 13-3 7 7 0 0 1 13 3c0 9-13 17-13 17z" fill="#E0A526" /></svg>
              <div><h3>2. Collect likes</h3><p>Share on your WhatsApp as often as you like. Only verified dentists&apos; likes count.</p></div>
            </div>
            <div className="ct-step">
              <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><rect width="56" height="56" rx="14" fill="#E3F6EA" /><path d="M18 14h20v8a10 10 0 0 1-20 0z" fill="#16A34A" /><rect x="25" y="31" width="6" height="7" fill="#16A34A" /><rect x="20" y="38" width="16" height="5" rx="2" fill="#16A34A" /></svg>
              <div><h3>3. Win on the {ANNOUNCE_DAY}nd</h3><p>Winners go live on the {ANNOUNCE_DAY}nd of next month at 8 PM, in the app and here, with a share card.</p></div>
            </div>
          </div>
          )}
        </section>

        <section aria-labelledby="ct-lb" style={{ paddingTop: 16 }}>
          <h2 id="ct-lb" className="ct-h2">Leaderboard</h2>
          <p className="ct-lead">
            {trackName} · {board.total === 0 ? 'no entries yet' : `${board.total} ${board.total === 1 ? 'entry' : 'entries'}`}
            {wk ? (board.awarded ? ' · Week\'s Best picked Sunday 8 PM' : ` · Week's Best needs ${MIN_WEEK_ENTRIES} entries`) : board.awarded ? ' · this list will be awarded' : ` · awarded once it has ${MIN_TRACK_ENTRIES} entries`}
          </p>
          <div className="ct-board">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <nav aria-label="Lists" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {board.tracks.map(t => <Link key={t.key} href={href({ track: t.key })} style={{ ...ui.chip(t.key === board.track), flex: 'none' }}>{t.label}</Link>)}
              </nav>

              <div className="ct-podium" aria-label="Top 3">
                {podium.map((r, i) => (
                  <div key={block[i].place} className="ct-pl">
                    {r ? (
                      <Link href={r.href} style={{ display: 'contents', color: 'inherit', textDecoration: 'none' }}>
                        {r.photo
                          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnails
                          ? <img src={r.photo} alt="" className="ct-av" />
                          : <span className="ct-av" style={{ background: '#1877F2' }}>{initials(r.name)}</span>}
                        <span className="ct-nm">{r.mine ? 'You' : r.name}</span>
                        <span className="ct-lk">{r.likes} {r.likes === 1 ? 'like' : 'likes'}</span>
                      </Link>
                    ) : (
                      <>
                        <span className="ct-av ct-empty">?</span>
                        <span className="ct-nm">Your name here</span>
                        <span className="ct-lk">0 likes</span>
                      </>
                    )}
                    <span className="ct-blk" style={{ height: block[i].h, background: block[i].bg }}>{block[i].place}</span>
                  </div>
                ))}
              </div>

              {board.rows.length === 0 && (
                <div className="ct-emptycall">
                  <b>Be the first on the board</b>
                  <span>{wk ? 'Nobody has entered this week yet. Enter early to collect the most likes.' : <>The first entries get the most days to collect likes.{c.entriesOpen ? ` ${daysToEnter} ${daysToEnter === 1 ? 'day' : 'days'} left to enter.` : ''}</>}</span>
                  {canEnter && <Link href={enterHref} className="ct-btn ct-gold" style={{ alignSelf: 'center', marginTop: 8 }}>{enterLabel}</Link>}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {board.rows.map(r => (
                  <Link key={r.entryId} href={r.href} style={{ ...ui.card, padding: 10, display: 'grid', gridTemplateColumns: '28px 48px minmax(0,1fr) auto', gap: 10, alignItems: 'center', textDecoration: 'none', color: '#0F1923', ...(r.mine ? { borderColor: '#16A34A', borderWidth: 2, background: '#ECFDF3' } : {}) }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: r.rank <= 3 ? '#9A6700' : '#475569' }}>{r.rank}</span>
                    {r.photo
                      // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnails
                      ? <img src={r.photo} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8 }} />
                      : <span style={{ width: 48, height: 48, borderRadius: 8, background: '#E2E8F0' }} />}
                    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</span>
                      <span style={{ fontSize: 13, color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {r.mine ? 'You' : r.name}{r.cityName ? ` · ${r.cityName}` : ''}
                        {r.qualified ? '' : <span style={{ color: '#1877F2', fontWeight: 700 }}>{` · Race to ${r.need}`}</span>}
                      </span>
                    </span>
                    <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'block', fontSize: 16, fontWeight: 800 }}>{r.likes}</span>
                      <span style={{ fontSize: 12, color: '#475569' }}>{r.gap === null ? 'Leader' : `−${r.gap}`}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <aside style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {board.me && (
                <section aria-label="My place" className="ct-panel" style={{ border: '2px solid #16A34A', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <h3>Your place in {trackName}</h3>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: 44, fontWeight: 800, lineHeight: 1 }}>#{board.me.rank}</span>
                    <span style={{ fontSize: 14, color: '#475569' }}>of {board.total} · {board.me.likes} verified likes</span>
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#15803D' }}>
                    {board.me.behind === null ? 'You are leading. Keep sharing.' : `${board.me.behind} ${board.me.behind === 1 ? 'like' : 'likes'} behind #${board.me.rank - 1}.`}
                  </span>
                  <RankCardShare entryId={board.me.entryId} track={board.track} rank={board.me.rank} trackLabel={trackName} />
                  {c.likesOpen && <AskButton entryId={board.me.entryId} left={board.me.asksLeft} />}
                </section>
              )}
              {viewer && el && !el.canEnter && (
                <div className="ct-panel" style={{ background: '#FFF8E6', borderColor: '#F1C76B', fontSize: 14, color: '#5B4300', lineHeight: 1.5 }}>{el.missing}</div>
              )}
              {!wk && (!viewer || (el && !el.prizeReady)) && (
                <section aria-label={`Race to ${need}`} className="ct-panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <h3>Race to {need} Followers</h3>
                  {el && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span>Your verified followers</span><b>{el.followers} / {need}</b></div>
                      <div style={{ height: 10, background: '#E2E8F0', borderRadius: 5, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, Math.round(el.followers / need * 100))}%`, height: '100%', background: '#1877F2' }} />
                      </div>
                    </>
                  )}
                  <span style={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>Enter now and collect likes. Reach {need} verified followers by {likesDay} and your entry can win a prize.{el?.student ? ' Students need 25, not 100.' : ''}</span>
                </section>
              )}
              {board.college && (
                <section aria-label="Mr and Miss Dentist" className="ct-panel" style={{ display: 'flex', flexDirection: 'column', gap: 6, borderColor: '#EF8232', background: '#FDF0E6' }}>
                  <h3>Mr Dentist and Miss Dentist · {board.college.name}</h3>
                  {board.college.mr || board.college.miss ? (
                    ([['Mr Dentist', board.college.mr], ['Miss Dentist', board.college.miss]] as const).map(([label, t]) => t ? (
                      <Link key={label} href={`/contests/e/${t.entryId}`} style={{ display: 'flex', flexDirection: 'column', textDecoration: 'none', color: '#0F172A' }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#9A3412' }}>{label}{c.likesOpen ? ' so far' : ''}</span>
                        <span style={{ fontSize: 15, fontWeight: 800 }}>{t.name}</span>
                        <span style={{ fontSize: 13, color: '#475569' }}>{t.title} · {t.likes} {t.likes === 1 ? 'like' : 'likes'}</span>
                      </Link>
                    ) : null)
                  ) : (
                    <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.5 }}>The top man and top woman of your college by likes this month. Starts once {board.college.minEntries} students of your college have entered ({board.total} so far). Invite your classmates.</p>
                  )}
                </section>
              )}
              {wk ? (
                wk.lastWinner ? (
                  <Link href={wk.lastWinner.href} className="ct-panel" style={{ display: 'flex', flexDirection: 'column', gap: 4, textDecoration: 'none', color: '#0F172A', borderColor: '#EF8232', background: '#FDF0E6' }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>Last Week&apos;s Best · {wk.lastWinner.weekLabel}</span>
                    <span style={{ fontSize: 16, fontWeight: 800 }}>{wk.lastWinner.title}</span>
                    <span style={{ fontSize: 13, color: '#475569' }}>{wk.lastWinner.name}{wk.lastWinner.cityName ? ` · ${wk.lastWinner.cityName}` : ''} · {wk.lastWinner.likes} likes</span>
                  </Link>
                ) : (
                  <section className="ct-panel" style={{ background: '#FDF0E6', borderColor: '#EF8232' }}>
                    <h3>Week&apos;s Best</h3>
                    <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.5 }}>Picked every Sunday at 8 PM, India time, once the week has {MIN_WEEK_ENTRIES} entries. The winner is shown on everyone&apos;s Home for 7 days.</p>
                  </section>
                )
              ) : board.excellence ? (
                <Link href={`/contests/e/${board.excellence.entryId}`} className="ct-panel" style={{ display: 'flex', flexDirection: 'column', gap: 4, textDecoration: 'none', color: '#0F1923', borderColor: '#E8C46A', background: '#FFF6DF' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#9A6700' }}>Clinical Excellence · picked by DentistIn</span>
                  <span style={{ fontSize: 16, fontWeight: 800 }}>{board.excellence.title}</span>
                  <span style={{ fontSize: 13, color: '#475569' }}>{board.excellence.name}{board.excellence.reason ? ` · ${board.excellence.reason}` : ''}</span>
                </Link>
              ) : (
                <section className="ct-panel" style={{ background: '#FFF6DF', borderColor: '#E8C46A' }}>
                  <h3>Clinical Excellence</h3>
                  <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.5 }}>One entry per list, picked by DentistIn for result, records, write-up and teaching value. Shown here after entries close on {closeDay}.</p>
                </section>
              )}
              {!wk && <section className="ct-panel">
                <h3>Winners night</h3>
                <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.5 }}>{c.label} winners go live on {announceDay} at 8 PM India time, in the app and here.</p>
              </section>}
            </aside>
          </div>
        </section>

        {!wk && (
        <section aria-labelledby="ct-win" style={{ paddingTop: 16 }}>
          <h2 id="ct-win" className="ct-h2">What You Can Win</h2>
          <p className="ct-lead">Every list with {MIN_TRACK_ENTRIES} or more entries gets its own winners.</p>
          <div className="ct-3">
            <div className="ct-pz"><span className="ct-med" style={{ background: '#C98E12' }}>1</span><h3>Popular Winner</h3><p>{type.reward_text || 'Cash, dental materials or equipment.'}</p></div>
            <div className="ct-pz"><span className="ct-med" style={{ background: '#1877F2' }}>★</span><h3>Clinical Excellence</h3><p>Picked by DentistIn for clinical result, clear records, clear write-up and teaching value.</p></div>
            <div className="ct-pz"><span className="ct-med" style={{ background: '#8EA0B2' }}>3</span><h3>Top 3 in each list</h3><p>Featured page and certificate, plus a share card of your rank for WhatsApp and Instagram.</p></div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {board.tracks.map(t => <span key={t.key} style={{ border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 12px', fontSize: 14 }}><b>{t.label}</b> · winner + top 3</span>)}
          </div>
        </section>
        )}

        <section className="ct-invite">
          <div>
            <h2 className="ct-h2" style={{ color: '#fff' }}>More colleagues, more likes</h2>
            <p style={{ margin: 0, color: '#C4D6EA' }}>Every verified colleague you bring can like your entry. Send your invite link on WhatsApp.</p>
          </div>
          {viewer
            ? <a href={waHref} target="_blank" rel="noopener noreferrer" className="ct-btn ct-gold">Share On WhatsApp</a>
            : <Link href="/join?ref=CONTEST-WEB" className="ct-btn ct-gold">Join Free</Link>}
        </section>

        <section aria-labelledby="ct-rules" style={{ paddingTop: 8 }}>
          <h2 id="ct-rules" className="ct-h2" style={{ marginBottom: 12 }}>Rules</h2>
          <details className="ct-det"><summary>How winners are picked</summary><ul>
            <li>Popular Winner: no judges. Most likes from dentists with the verification badge wins. Students count too. A tie goes to the entry that got there first.</li>
            <li>Clinical Excellence: picked by DentistIn for clinical result, clear records, clear write-up, teaching value and rules kept. Later a jury of dentists with 25+ cases and 500+ followers takes over; nobody judges their own entry.</li>
          </ul></details>
          <details className="ct-det"><summary>Who can enter and win</summary><ul>
            <li>To enter: the verification badge.</li>
            <li>Students: an approved college ID (Get Verified) instead of the badge.</li>
            <li>To win a prize: at least {MIN_FOLLOWERS} verified followers (with the badge) by the time likes close (Race to {MIN_FOLLOWERS}). Students need {MIN_FOLLOWERS_STUDENT}. The top entry that has reached its number wins.</li>
            <li>Mr Dentist and Miss Dentist of each college: the top man and top woman among that college&apos;s students by likes in the month, once {MIN_TRACK_ENTRIES} students of the college have entered.</li>
            <li>Only entries posted this month can win. Up to {MAX_ENTRIES_PER_CONTEST} entries a month.</li>
          </ul></details>
          <details className="ct-det"><summary>Likes and fair play</summary><ul>
            <li>One like per dentist per entry. You can&apos;t like your own.</li>
            <li>Share your entry on your own WhatsApp as often as you like. Inside DentistIn you can ask up to {MAX_ASKS} colleagues per entry each month.</li>
            <li>Like spikes and accounts that only like each other are checked before results.</li>
          </ul></details>
          <details className="ct-det"><summary>Weekly challenge</summary><ul>
            <li>Same contests and lists as the month. A week runs from Sunday 8 PM to the next Sunday 8 PM, India time.</li>
            <li>Entries made in the week count. Only likes from verified dentists given in that week count for the week. The same like also counts for the month.</li>
            <li>No follower minimum for the week. The week&apos;s #1 in All India wins Week&apos;s Best once the week has {MIN_WEEK_ENTRIES} or more entries and at least one like. A tie goes to the entry that got there first.</li>
            <li>Week&apos;s Best is recognition only: a badge on your profile and 7 days on Home. No cash or goods.</li>
            <li>A weekly entry is also your entry for the month and uses one of your {MAX_ENTRIES_PER_CONTEST} monthly entries. After the {'25th'} monthly entries close; entries made after that count for their week only.</li>
          </ul></details>
          <details className="ct-det"><summary>Privacy</summary><ul>
            <li>Others see only name, city, entry and like count. Who liked, follower lists and contact details stay private. Share cards never show case photos.</li>
          </ul></details>
        </section>
      </main>
    </NationalShell>
  )
}

// Page styles (media queries need real CSS). Prefixed ct- to stay local.
const CSS = `
.ct-wrap{max-width:1040px;margin:0 auto;padding-left:max(16px,4vw);padding-right:max(16px,4vw);box-sizing:border-box;width:100%}
.ct-stage{background:radial-gradient(ellipse 60% 90% at 78% 0%,#1f6fb8 0%,#0B3F73 55%,#082c52 100%);color:#fff;padding-top:28px;overflow:hidden}
.ct-stagegrid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:24px;align-items:end}
.ct-seg{display:inline-grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:12px;background:rgba(255,255,255,.12);margin-bottom:14px}
.ct-seg a{min-height:40px;padding:0 18px;display:flex;align-items:center;justify-content:center;border-radius:9px;color:#fff;font-weight:700;font-size:14px;text-decoration:none}
.ct-seg a.on{background:#fff;color:#0F172A}
.ct-num{width:40px;height:40px;border-radius:12px;background:#1877F2;color:#fff;display:grid;place-items:center;font-weight:800;font-size:18px}
.ct-tab{border:1px solid rgba(255,255,255,.35);color:#fff;border-radius:999px;padding:7px 14px;font-size:14px;font-weight:700;text-decoration:none}
.ct-tab.on{background:#fff;color:#0B3F73;border-color:#fff}
.ct-h1{font-family:var(--font-heading);font-size:clamp(32px,5.2vw,52px);line-height:1.08;letter-spacing:-.02em;margin:6px 0 10px;color:#fff}
.ct-h2{font-family:var(--font-heading);font-size:24px;letter-spacing:-.02em;line-height:1.15;margin:0 0 6px}
.ct-lead{color:#475569;margin:0 0 16px;font-size:15px}
.ct-btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border-radius:10px;font-weight:700;font-size:16px;text-decoration:none}
.ct-gold{background:#E0A526;color:#1B1300}
.ct-ghost{border:1.5px solid rgba(255,255,255,.6);color:#fff}
.ct-trophy{position:relative;height:300px}
.ct-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.ct-step{border:1px solid #E2E8F0;border-radius:14px;padding:16px;background:#fff;display:grid;grid-template-columns:56px minmax(0,1fr);gap:12px;align-items:start}
.ct-step h3,.ct-pz h3,.ct-panel h3{font-family:var(--font-heading);font-size:17px;margin:0 0 4px}
.ct-step p,.ct-pz p{margin:0;font-size:15px;color:#475569;line-height:1.5}
.ct-board{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr);gap:18px;align-items:start}
.ct-podium{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:end}
.ct-pl{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;min-width:0}
.ct-av{width:64px;height:64px;border-radius:50%;object-fit:cover;display:grid;place-items:center;font-family:var(--font-heading);font-weight:800;font-size:20px;color:#fff;border:3px solid #E0A526;box-sizing:border-box}
.ct-empty{background:transparent;border:2px dashed #94A3B8;color:#64748B;font-size:26px}
.ct-nm{font-weight:700;font-size:14px;line-height:1.25;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ct-lk{font-size:13px;color:#475569}
.ct-blk{width:100%;border-radius:10px 10px 0 0;display:grid;place-items:center;font-family:var(--font-heading);font-weight:800;font-size:28px;color:#fff}
.ct-emptycall{border:2px dashed #CBD5E1;border-radius:14px;padding:18px;text-align:center;color:#475569;display:flex;flex-direction:column;gap:4px}
.ct-emptycall b{color:#0F1923;font-size:17px}
.ct-panel{border:1px solid #E2E8F0;border-radius:14px;padding:16px;background:#fff}
.ct-pz{border:1px solid #E2E8F0;border-radius:14px;padding:16px;background:#fff}
.ct-med{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-family:var(--font-heading);font-weight:800;color:#fff;margin-bottom:8px}
.ct-invite{background:#0B3F73;color:#fff;border-radius:16px;padding:22px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:center;margin-top:16px}
.ct-det{border:1px solid #E2E8F0;border-radius:14px;background:#fff;padding:0 16px;margin-bottom:10px}
.ct-det summary{cursor:pointer;font-weight:700;padding:13px 0}
.ct-det ul{margin:0 0 14px;padding-left:20px;color:#475569;font-size:15px;line-height:1.55}
@media(prefers-reduced-motion:no-preference){.ct-beam{animation:ct-sway 6s ease-in-out infinite alternate;transform-origin:50% 0;transform-box:fill-box}}
@keyframes ct-sway{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}
@media(max-width:820px){.ct-stagegrid{grid-template-columns:minmax(0,1fr)}.ct-trophy{height:190px;order:-1}.ct-board,.ct-3{grid-template-columns:minmax(0,1fr)}}
@media(max-width:520px){.ct-invite{grid-template-columns:minmax(0,1fr)}.ct-av{width:54px;height:54px}}
`
