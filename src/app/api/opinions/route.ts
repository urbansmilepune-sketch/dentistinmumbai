// POST /api/opinions — "Ask colleagues for an opinion" (1 Dec 2026).
// Body: { caseId? | askId?, people: [{ dentistId } | { name, phone }], note? }
// Up to 3 colleagues; rules and WhatsApp limits in src/lib/opinions.ts.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { canUseDentistTools, loadVerifyInfo } from '@/lib/verification'
import { createOpinionRequests, MAX_PER_REQUEST, type Person } from '@/lib/opinions'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const maxDuration = 30

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })
  if (!canUseDentistTools(await loadVerifyInfo(viewer.id))) {
    return NextResponse.json({ error: 'Add your State Dental Council registration number first.', verify: true }, { status: 403 })
  }

  const json = await request.json().catch(() => null) as { caseId?: string; askId?: string; people?: unknown[]; note?: string } | null
  const caseId = typeof json?.caseId === 'string' && UUID.test(json.caseId) ? json.caseId : undefined
  const askId = !caseId && typeof json?.askId === 'string' && UUID.test(json.askId) ? json.askId : undefined
  if (!caseId && !askId) return NextResponse.json({ error: 'Nothing to ask about.' }, { status: 400 })

  const people: Person[] = []
  for (const p of (Array.isArray(json?.people) ? json!.people : []).slice(0, MAX_PER_REQUEST)) {
    const o = (p || {}) as Record<string, unknown>
    if (typeof o.dentistId === 'string' && UUID.test(o.dentistId)) people.push({ dentistId: o.dentistId })
    else if (typeof o.name === 'string' && typeof o.phone === 'string') people.push({ name: o.name, phone: o.phone })
  }

  const res = await createOpinionRequests({
    asker: { id: viewer.id, name: viewer.name, city: viewer.city },
    target: { caseId, askId }, people, note: typeof json?.note === 'string' ? json.note : undefined,
  })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ ok: true, requests: res.requests })
}
