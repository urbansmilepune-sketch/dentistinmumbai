// GET /api/app/communities/<slug>/manage  (React Native app, 7 Dec 2026):
// the admin / moderator panel, as on dentistinindia.in/c/<slug>/manage.
// Actions use POST /api/communities/<id>/members and /reports, and PATCH
// /api/communities/<id> for the details (admin only).
import { NextResponse } from 'next/server'
import { adminDb } from '@/lib/national'
import {
  COMMUNITY_KINDS, PRIVACY_OPTIONS, inviteStats, inviteUrl, isManager, loadMembers, openReports,
} from '@/lib/communities'
import { communityCtx, fail, NO_STORE } from '@/lib/communityApi'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const ctx = await communityCtx((await params).slug)
  if (ctx instanceof NextResponse) return ctx
  const { viewer, community: c, role } = ctx
  if (!isManager(role)) return fail('Only the admin and moderators can manage this community.', 403)
  const db = adminDb()
  const [stats, pending, reports, members] = await Promise.all([
    inviteStats(c, db), loadMembers(c.id, ['pending'], db), openReports(c.id, db), loadMembers(c.id, ['admin', 'moderator', 'member'], db),
  ])
  const flat = (m: Awaited<ReturnType<typeof loadMembers>>[number]) => ({ ...m.person, role: m.role, joinedAt: m.joinedAt, viaLink: m.viaLink })
  return NextResponse.json({
    id: c.id, slug: c.slug, name: c.name, myRole: role, meId: viewer.id, members: c.member_count,
    invite: { url: inviteUrl(c), text: `Join our community "${c.name}" on DentistIn: ${inviteUrl(c)}` },
    stats, pending: pending.map(flat), reports, memberList: members.map(flat),
    details: { name: c.name, about: c.about || '', rules: c.rules || '', kind: c.kind, privacy: c.privacy, college: c.college || '', city: c.city },
    kinds: COMMUNITY_KINDS.map(k => ({ slug: k.slug, label: k.label })),
    privacy: PRIVACY_OPTIONS.map(p => ({ slug: p.slug, label: p.label, line: p.line })),
  }, { headers: NO_STORE })
}
