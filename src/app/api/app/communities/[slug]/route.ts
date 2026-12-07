// GET /api/app/communities/<slug>?tab=posts|library|events|members&i=<code>
// (React Native app, 7 Dec 2026): one community, as on dentistinindia.in/c/<slug>.
// Not a member: the invite view (about, rules, latest posts, my join state).
// Member: the feed for the tab (or the member list). Writes use the
// website's /api/communities/* and /api/community-posts/* routes.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { inviteUrl, isManager, isMember, kindLabel, loadFeed, loadMembers, markSeen, privacyLabel } from '@/lib/communities'
import { communityCtx, NO_STORE } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const ctx = await communityCtx(slug)
  if (ctx instanceof NextResponse) return ctx
  const { viewer, community: comm, role } = ctx
  const sp = request.nextUrl.searchParams
  const code = (sp.get('i') || '').toUpperCase() === comm.invite_code ? comm.invite_code : null
  if (comm.privacy === 'private' && !role && !code) return NextResponse.json({ error: 'Community not found.' }, { status: 404 })
  const db = adminDb()
  const { data: founderRow } = await db.from('dentists').select('name').eq('id', comm.created_by).maybeSingle()
  const base = {
    id: comm.id, slug: comm.slug, name: comm.name, about: comm.about, rules: comm.rules,
    kindLabel: kindLabel(comm.kind), privacy: comm.privacy, privacyLabel: privacyLabel(comm.privacy),
    place: comm.college || cityNameOf(comm.city), members: comm.member_count,
    founder: drName((founderRow as { name?: string } | null)?.name, 'a dentist'),
    role, manager: isManager(role), code,
    invite: isMember(role) ? { url: inviteUrl(comm), text: `Join our community "${comm.name}" on DentistIn: ${inviteUrl(comm)}` } : null,
  }
  if (!isMember(role)) {
    const { data: latest } = await db.from('community_posts').select('id, kind, title, reply_count').eq('community_id', comm.id).eq('status', 'live')
      .in('kind', ['case', 'question', 'poll', 'event']).order('created_at', { ascending: false }).limit(3)
    return NextResponse.json({ ...base, latest: latest || [], posts: [], memberList: [] }, { headers: NO_STORE })
  }
  const t = sp.get('tab')
  const tab = t === 'library' || t === 'events' || t === 'members' ? t : 'posts'
  await markSeen(comm.id, viewer.id, db)
  if (tab === 'members') {
    const list = await loadMembers(comm.id, ['admin', 'moderator', 'member'], db)
    return NextResponse.json({ ...base, tab, posts: [], memberList: list.map(m => ({ ...m.person, role: m.role })) }, { headers: NO_STORE })
  }
  const feed = await loadFeed(comm, viewer.id, role, { tab, q: sp.get('q'), tag: sp.get('tag'), solved: sp.get('solved') === '1' }, db)
  return NextResponse.json({ ...base, tab, posts: feed.posts, tags: feed.tags, memberList: [] }, { headers: NO_STORE })
}
