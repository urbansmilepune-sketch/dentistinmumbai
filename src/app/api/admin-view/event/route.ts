// POST /api/admin-view/event { kind: 'save', detail } | { kind: 'mode', mode }
// From inside an admin-opened clinic panel only (valid dn_admin_view cookie).
// 'save' records one change made in Edit mode; 'mode' switches View Only /
// Edit and re-signs the cookie. See src/lib/adminView.ts.

import { NextRequest, NextResponse } from 'next/server'
import { serviceClient } from '@/lib/adminAuth'
import { verifyAdminView, signPayload, adminViewCookieOptions } from '@/lib/adminView'
import { ADMIN_VIEW_COOKIE } from '@/lib/adminViewToken'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const view = verifyAdminView(request.cookies.get(ADMIN_VIEW_COOKIE)?.value)
  if (!view) return NextResponse.json({ ok: false }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const db = serviceClient()

  if (body?.kind === 'mode') {
    const mode = body?.mode === 'edit' ? 'edit' : 'view'
    const next = { ...view, m: mode as 'view' | 'edit' }
    await db.from('admin_clinic_access').update({ mode }).eq('id', view.a)
    await db.from('admin_clinic_access_events').insert({ access_id: view.a, kind: 'mode', detail: mode })
    const res = NextResponse.json({ ok: true, mode })
    res.cookies.set(ADMIN_VIEW_COOKIE, signPayload(next), adminViewCookieOptions(view.exp))
    return res
  }

  if (body?.kind === 'save') {
    if (view.m !== 'edit') return NextResponse.json({ ok: false })
    const detail = String(body?.detail || '').replace(/\s+/g, ' ').slice(0, 300)
    await db.from('admin_clinic_access_events').insert({ access_id: view.a, kind: 'save', detail })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ ok: false }, { status: 400 })
}
