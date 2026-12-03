// GET /api/app/ask/[id]  (React Native app, Dec 2026)
// An Ask DentistIn answer for the app's answer screen. Same rule as the
// website's /ask/[id] page: any signed-in dentist can read a finished answer.
// The question itself is asked with the existing POST /api/ask.

import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import type { AskAnswer } from '@/lib/askDentistIn'
import { NATIONAL_ORIGIN } from '@/config/cities'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return fail('Answer not found.', 404)
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)

  const { data: row } = await db.from('ask_questions').select('id, dentist_id, question, status, answer, created_at').eq('id', id).maybeSingle()
  if (!row || row.status === 'failed' || row.status === 'hidden') return fail('Answer not found.', 404)
  const a = (row.answer || { short: '', points: [], caveat: '', sources: [], cases: [] }) as AskAnswer
  return NextResponse.json({
    id: row.id,
    question: row.question,
    status: row.status,
    mine: row.dentist_id === me.id,
    createdAt: row.created_at,
    shareUrl: `${NATIONAL_ORIGIN}/ask/${row.id}`,
    answer: {
      short: a.short || '',
      points: (a.points || []).map(p => ({ text: p.text, refs: p.refs || [] })),
      caveat: a.caveat || '',
      sources: (a.sources || []).map(s => ({ n: s.n, title: s.title, journal: s.journal, year: s.year, url: `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/` })),
      cases: (a.cases || []).map(c => ({ id: c.id, title: c.title, replies: c.replies })),
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
