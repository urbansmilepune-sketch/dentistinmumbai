// POST /api/ask — Ask DentistIn v1 (1 Dec 2026). A signed-in dentist asks a
// clinical question; we answer only from PubMed abstracts (src/lib/askDentistIn.ts)
// and store the question + answer in ask_questions (SQL:
// supabase/migrations/20261201120000_ask_dentistin.sql). Shares the daily
// AI budget with the other AI helpers (src/lib/aiUsage.ts).
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist, isMissingColumnError } from '@/lib/national'
import { askDentistIn, looksIdentifying } from '@/lib/askDentistIn'
import { AIUnavailableError } from '@/lib/anthropic'
import { checkAiRateLimit, logAiUsage } from '@/lib/aiUsage'
import { canUseDentistTools, loadVerifyInfo } from '@/lib/verification'

export const maxDuration = 60

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })

  const json = await request.json().catch(() => null) as { question?: string } | null
  const question = String(json?.question || '').replace(/\s+/g, ' ').trim()
  if (question.length < 10) return NextResponse.json({ error: 'Write a little more (at least 10 characters).' }, { status: 400 })
  if (question.length > 500) return NextResponse.json({ error: 'Keep the question under 500 characters.' }, { status: 400 })
  if (looksIdentifying(question)) {
    return NextResponse.json({ error: 'Please remove phone numbers, emails or ID numbers. Ask about the clinical problem only.' }, { status: 400 })
  }

  // Dentists only: verified, or registration number on file (1 Dec 2026).
  if (!canUseDentistTools(await loadVerifyInfo(viewer.id))) {
    return NextResponse.json({ error: 'Add your State Dental Council registration number first.', verify: true }, { status: 403 })
  }

  const limit = await checkAiRateLimit(viewer.id)
  if (!limit.ok) return NextResponse.json({ error: 'You have reached today’s limit for AI questions. It resets at midnight.' }, { status: 429 })

  // Row first, so a missing table (SQL not run yet) costs no AI call.
  const db = adminDb()
  const { data: row, error: insErr } = await db.from('ask_questions')
    .insert({ dentist_id: viewer.id, question, status: 'failed' }).select('id').single()
  if (insErr || !row) {
    if (isMissingColumnError(insErr)) return NextResponse.json({ error: 'Ask DentistIn opens soon.' }, { status: 503 })
    return NextResponse.json({ error: 'Could not save your question. Please try again.' }, { status: 500 })
  }

  try {
    const result = await askDentistIn(question)
    await logAiUsage(viewer.id, 'ask_dentistin', result.tokens)
    if (result.status === 'rejected') {
      await db.from('ask_questions').delete().eq('id', row.id)
      return NextResponse.json({ error: result.message }, { status: 400 })
    }
    await db.from('ask_questions').update({
      status: result.status, answer: result.answer, source_count: result.answer.sources.length,
    }).eq('id', row.id)
    return NextResponse.json({ ok: true, id: row.id, status: result.status })
  } catch (err) {
    console.error('[ask-dentistin]', err instanceof Error ? err.message : err)
    if (err instanceof AIUnavailableError) {
      return NextResponse.json({ error: 'Ask DentistIn is not available right now. Please try again in a few minutes.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
