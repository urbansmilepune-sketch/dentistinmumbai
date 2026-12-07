// GET /api/app/communities/meta  (React Native app, 7 Dec 2026): the choices
// for the Start a Community form and whether I can start one. Creating uses
// POST /api/communities, same as dentistinindia.in/communities/new.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { COMMUNITY_KINDS, DEFAULT_RULES, PRIVACY_OPTIONS, canStart, communitiesEnabled } from '@/lib/communities'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!communitiesEnabled()) return NextResponse.json({ enabled: false }, { headers: { 'Cache-Control': 'no-store' } })
  const start = await canStart(viewer.id)
  return NextResponse.json({
    enabled: true, canStart: start.ok, reason: start.reason ?? null, city: viewer.city ?? null,
    kinds: COMMUNITY_KINDS.map(k => ({ slug: k.slug, label: k.label })),
    privacy: PRIVACY_OPTIONS.map(p => ({ slug: p.slug, label: p.label, line: p.line })),
    defaultRules: DEFAULT_RULES,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
