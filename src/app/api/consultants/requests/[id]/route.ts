// POST /api/consultants/requests/<id> — answer or update a consultant request.
//   consultant: { action: 'accept' | 'decline' | 'other_day', day? }
//   GP:         { action: 'accept_suggested' | 'cancel' | 'rate', rating? }
// Fees (3 Dec 2026):
//   consultant: { action: 'counter', lines: [{ name, amount }], visit?, note? }  (a new price)
//   GP:         { action: 'accept_price' }  or  { action: 'negotiate', lines, visit?, note? }
// The same logic runs for WhatsApp button taps (src/lib/consultants.ts).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { answerRequest, consultantsEnabled, type Action } from '@/lib/consultants'
import { looksIdentifying } from '@/lib/askDentistIn'

const ACTIONS: Action[] = ['accept', 'other_day', 'decline', 'accept_suggested', 'cancel', 'rate', 'counter', 'accept_price', 'negotiate']

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!consultantsEnabled()) return NextResponse.json({ error: 'Consultant requests open soon.' }, { status: 503 })
  const { id } = await ctx.params
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const j = await request.json().catch(() => null) as { action?: string; day?: string; rating?: string; lines?: Array<{ name?: unknown; amount?: unknown }>; visit?: unknown; note?: unknown } | null
  const action = j?.action as Action
  if (!ACTIONS.includes(action)) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  if (j?.note && looksIdentifying(String(j.note))) return NextResponse.json({ error: 'Please remove phone numbers, emails or ID numbers from the note.' }, { status: 400 })
  if (action === 'other_day' && !String(j?.day || '').trim()) return NextResponse.json({ error: 'Write the day and time that works for you.' }, { status: 400 })
  const res = await answerRequest(id, viewer.id, action, { day: j?.day, rating: j?.rating, price: { lines: Array.isArray(j?.lines) ? j.lines.slice(0, 20) : [], visit: j?.visit, note: j?.note } })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ ok: true, message: res.message })
}
