// POST /api/opinion/<token> — one-tap reply from the private link in an
// "Ask colleagues" WhatsApp message. No sign-in: the token is the key.
// Body: { text, name? }. See src/lib/opinions.ts for where the reply goes.
import { NextRequest, NextResponse } from 'next/server'
import { replyToOpinion } from '@/lib/opinions'
import { guardRequest } from '@/lib/apiGuards'

export async function POST(request: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const limited = guardRequest(request, 'opinion-reply', { max: 20, windowMs: 10 * 60 * 1000 })
  if (limited) return limited
  const { token } = await ctx.params
  const json = await request.json().catch(() => null) as { text?: string; name?: string } | null
  const res = await replyToOpinion(token, String(json?.text || ''), String(json?.name || ''))
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ ok: true, public: res.public })
}
