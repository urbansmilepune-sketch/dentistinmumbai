import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import CommunityTile from '@/components/national/communities/CommunityTile'
import Composer from '@/components/national/communities/Composer'
import JoinButton from '@/components/national/communities/JoinButton'
import LeaveButton from '@/components/national/communities/LeaveButton'
import PostCard from '@/components/national/communities/PostCard'
import { BLUE, c } from '@/components/national/communities/styles'
import { adminDb, cityNameOf, getViewerDentist, isNationalRequest } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { messagesEnabled } from '@/lib/dentistMessages'
import {
  communitiesEnabled, initialsOfName, isManager, isMember, kindLabel, loadCommunity, loadFeed, loadMembers, markSeen,
  openReports, privacyLabel, roleIn,
} from '@/lib/communities'

export const dynamic = 'force-dynamic'

type SP = { tab?: string; q?: string; tag?: string; solved?: string; i?: string }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const comm = communitiesEnabled() ? await loadCommunity(slug) : null
  // The invite link shows the community name in WhatsApp's preview, except for private ones.
  const title = comm && comm.status === 'live' && comm.privacy !== 'private' ? `${comm.name} | DentistIn Communities` : 'DentistIn Communities'
  return { title, description: 'A community of verified dentists on DentistIn: cases, questions and polls.', robots: { index: false, follow: false } }
}

// /c/<slug>: a community (6 Dec 2026, mockup screens 2, 3 and 5).
// Members see the feed, Case Library, Events and Members tabs; everyone else
// sees the invite page. Private communities need the invite link (?i=).
export default async function CommunityPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  if (!(await isNationalRequest()) || !communitiesEnabled()) notFound()
  const { slug } = await params
  const sp = await searchParams
  const comm = await loadCommunity(slug)
  if (!comm || comm.status !== 'live') notFound()
  const viewer = await getViewerDentist()
  const role = await roleIn(comm.id, viewer?.id)
  const code = typeof sp.i === 'string' && sp.i.toUpperCase() === comm.invite_code ? comm.invite_code : null
  if (comm.privacy === 'private' && !role && !code) notFound()

  const db = adminDb()
  const { data: founderRow } = await db.from('dentists').select('name').eq('id', comm.created_by).maybeSingle()
  const founder = drName((founderRow as { name?: string } | null)?.name, 'a dentist')
  const place = comm.college || cityNameOf(comm.city)
  const headerLine = `${comm.member_count.toLocaleString('en-IN')} member${comm.member_count === 1 ? '' : 's'} · ${privacyLabel(comm.privacy)} · Run by ${founder}`

  // ── Not a member yet: the invite page. ──
  if (!isMember(role)) {
    const { data: latest } = await db.from('community_posts').select('id, kind, title, reply_count').eq('community_id', comm.id).eq('status', 'live')
      .in('kind', ['case', 'question', 'poll', 'event']).order('created_at', { ascending: false }).limit(3)
    const next = `/c/${comm.slug}${code ? `?i=${code}` : ''}`
    return (
      <NationalShell badge="Communities">
        <main style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ ...c.card, padding: 20, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', textAlign: 'center' }}>
            <CommunityTile name={comm.name} initials={initialsOfName(comm.name)} size={64} />
            {code && <span style={{ fontSize: 13.5, color: '#475569' }}>You are invited to</span>}
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0F1923', fontFamily: 'var(--font-heading)' }}>{comm.name}</h1>
            <span style={{ fontSize: 13.5, color: '#334155' }}>{kindLabel(comm.kind)}{place ? ` · ${place}` : ''}</span>
            <span style={{ fontSize: 13.5, color: '#334155' }}>{headerLine}</span>
            {comm.about && <p style={{ margin: 0, fontSize: 14.5, color: '#334155', lineHeight: 1.55 }}>{comm.about}</p>}
          </div>
          {(latest || []).length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={{ margin: 0, ...c.section }}>Latest Inside</h2>
              {((latest || []) as Array<{ id: string; kind: string; title: string | null; reply_count: number }>).map(p => (
                <div key={p.id} style={{ ...c.card, padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>{p.title || (p.kind === 'poll' ? 'A poll for members' : 'A post for members')}</div>
                    <div style={{ fontSize: 12.5, color: '#64748B' }}>{p.reply_count} {p.kind === 'case' || p.kind === 'question' ? 'opinions' : 'replies'} · members only</div>
                  </div>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" role="img" aria-label="Members only"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                </div>
              ))}
            </section>
          )}
          {comm.rules && (
            <div style={{ background: '#F4F7FB', borderRadius: 12, padding: '12px 14px', fontSize: 13.5, color: '#334155', lineHeight: 1.5 }}>
              <b style={{ color: '#0F1923' }}>Community Rules</b><br />{comm.rules}
            </div>
          )}
          {role === 'pending' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              <p role="status" style={{ margin: 0, fontWeight: 600, color: '#166534', fontSize: 14.5 }}>Request sent. The admin will approve you soon.</p>
              <LeaveButton communityId={comm.id} name={comm.name} pending />
            </div>
          ) : viewer ? (
            <JoinButton communityId={comm.id} slug={comm.slug} privacy={comm.privacy} code={code} big />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Link href={`/for-dentists/login?next=${encodeURIComponent(next)}`} style={{ ...c.btn, minHeight: 50 }}>Sign In To Join</Link>
              <Link href="/for-dentists/register" style={{ ...c.btnGhost, minHeight: 46 }}>New Here? Join DentistIn Free</Link>
              <p style={{ margin: 0, fontSize: 13, color: '#475569', textAlign: 'center', lineHeight: 1.5 }}>Already on DentistIn? Sign in the way you do on your city site and you land straight back here. New dentists sign up in about a minute, then open this link again.</p>
            </div>
          )}
          <p style={{ margin: 0, fontSize: 12.5, color: '#64748B', textAlign: 'center' }}>Only members see posts. No phone numbers are shown. No patient names or faces.</p>
        </main>
      </NationalShell>
    )
  }

  // ── Member view. ──
  const messagesOn = messagesEnabled()
  const tab = sp.tab === 'library' || sp.tab === 'events' || sp.tab === 'members' ? sp.tab : 'posts'
  const manager = isManager(role)
  await markSeen(comm.id, viewer!.id, db)
  const [feed, members, pendingCount, reports] = await Promise.all([
    tab === 'members' ? Promise.resolve(null) : loadFeed(comm, viewer!.id, role, { tab, q: sp.q || null, tag: sp.tag || null, solved: sp.solved === '1' }, db),
    tab === 'members' ? loadMembers(comm.id, ['admin', 'moderator', 'member'], db) : Promise.resolve([]),
    manager ? db.from('community_members').select('dentist_id', { count: 'exact', head: true }).eq('community_id', comm.id).eq('role', 'pending').then(r => r.count ?? 0) : Promise.resolve(0),
    manager ? openReports(comm.id, db) : Promise.resolve([]),
  ])
  const tabHref = (t: string, extra = '') => `/c/${comm.slug}${t === 'posts' ? '' : `?tab=${t}`}${extra}`
  const libHref = (patch: { tag?: string | null; solved?: boolean }) => {
    const u = new URLSearchParams({ tab: 'library' })
    if (sp.q) u.set('q', sp.q)
    const tag = patch.tag === undefined ? sp.tag : patch.tag
    if (tag) u.set('tag', tag)
    if (patch.solved ?? sp.solved === '1') u.set('solved', '1')
    return `/c/${comm.slug}?${u.toString()}`
  }
  const tabs = [{ k: 'posts', l: 'Posts' }, { k: 'library', l: 'Case Library' }, { k: 'events', l: 'Events' }, { k: 'members', l: 'Members' }]

  return (
    <NationalShell badge="Communities">
      <div style={{ background: BLUE, color: '#fff' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '18px 16px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <Link href="/communities" aria-label="All communities" style={{ color: '#fff', minWidth: 44, minHeight: 44, display: 'grid', placeItems: 'center', marginLeft: -12 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </Link>
            <div style={{ flex: 1, minWidth: 200 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-heading)' }}>{comm.name}</h1>
              <div style={{ fontSize: 13.5, opacity: 0.95 }}>{headerLine}</div>
            </div>
            {manager && (
              <Link href={`/c/${comm.slug}/manage`} style={{ ...c.btnGhost, background: '#fff', border: 0, minHeight: 40 }}>
                Manage{pendingCount + reports.length ? ` (${pendingCount + reports.length})` : ''}
              </Link>
            )}
          </div>
          <nav aria-label="Community sections" style={{ display: 'flex', gap: 18, overflowX: 'auto' }}>
            {tabs.map(t => (
              <Link key={t.k} href={tabHref(t.k)} aria-current={tab === t.k ? 'page' : undefined}
                style={{ padding: '10px 0', fontSize: 14.5, fontWeight: 700, color: tab === t.k ? '#fff' : '#D6E8F7', textDecoration: 'none', borderBottom: tab === t.k ? '3px solid #fff' : '3px solid transparent', whiteSpace: 'nowrap' }}>{t.l}</Link>
            ))}
          </nav>
        </div>
      </div>

      <main style={{ maxWidth: 760, margin: '0 auto', padding: '16px 16px 64px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {tab === 'posts' && <Composer communityId={comm.id} canPostEvents={manager} />}

        {tab === 'library' && (
          <>
            <form action={`/c/${comm.slug}`} style={{ display: 'flex', gap: 8 }}>
              <input type="hidden" name="tab" value="library" />
              <label htmlFor="cm-lib-q" style={{ position: 'absolute', left: -9999 }}>Search this community&apos;s cases</label>
              <input id="cm-lib-q" name="q" defaultValue={sp.q || ''} placeholder="Search cases and questions, e.g. MB2" style={{ ...c.input, flex: 1 }} />
              <button type="submit" style={c.btn}>Search</button>
            </form>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Link href={libHref({ tag: null, solved: false })} style={c.chip(!sp.tag && sp.solved !== '1')}>All</Link>
              <Link href={libHref({ solved: sp.solved !== '1' })} style={c.chip(sp.solved === '1')}>Solved</Link>
              {feed!.tags.map(t => <Link key={t.tag} href={libHref({ tag: sp.tag === t.tag ? null : t.tag })} style={c.chip(sp.tag === t.tag)}>#{t.tag} · {t.count}</Link>)}
            </div>
            <p style={{ margin: 0, ...c.muted }}>{feed!.total} {sp.q ? `match${feed!.total === 1 ? 'es' : ''} for "${sp.q}"` : `case${feed!.total === 1 ? '' : 's'} and question${feed!.total === 1 ? '' : 's'}`} · every case stays here, searchable</p>
          </>
        )}

        {tab === 'members' ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {comm.about && <p style={{ ...c.card, margin: 0, fontSize: 14.5, lineHeight: 1.55, color: '#334155' }}>{comm.about}</p>}
            {comm.rules && <p style={{ margin: 0, background: '#F4F7FB', borderRadius: 12, padding: '12px 14px', fontSize: 13.5, color: '#334155', lineHeight: 1.5 }}><b style={{ color: '#0F1923' }}>Community Rules</b><br />{comm.rules}</p>}
            <div style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {members.map(m => (
                <div key={m.person.id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <Avatar name={m.person.name} photo={m.person.photo} size={36} />
                  <div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
                    {m.person.slug ? <Link href={`/professional/${m.person.slug}`} style={{ fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{m.person.name}</Link> : <b>{m.person.name}</b>}
                    {m.role !== 'member' && <> <span style={c.tag('#E6F0F9', '#0B5A96')}>{m.role === 'admin' ? 'Admin' : 'Moderator'}</span></>}
                    <div style={{ fontSize: 12.5, color: '#64748B' }}>{m.person.line}</div>
                  </div>
                  {messagesOn && m.person.slug && m.person.id !== viewer!.id && <Link href={`/messages/to/${m.person.slug}`} style={{ ...c.btnPlain, textDecoration: 'none' }}>Message</Link>}
                </div>
              ))}
            </div>
            {role !== 'admin' && <LeaveButton communityId={comm.id} name={comm.name} />}
          </section>
        ) : feed!.posts.length === 0 ? (
          <div style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <b style={{ fontSize: 15 }}>{tab === 'events' ? 'No events yet.' : tab === 'library' ? 'Nothing here yet.' : 'Be the first to post.'}</b>
            <span style={{ fontSize: 14, color: '#475569' }}>{tab === 'events' ? (manager ? 'Post a case night or a meet-up from the Posts tab.' : 'The admin posts case nights and meet-ups here.') : 'Share a case or ask a question. Members get a weekly nudge with what is new.'}</span>
          </div>
        ) : (
          feed!.posts.map(p => <PostCard key={p.id} post={p} slug={comm.slug} role={role} />)
        )}
        <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#64748B', textAlign: 'center' }}>Only members see posts. No phone numbers shown. No patient names or faces.</p>
      </main>
    </NationalShell>
  )
}
