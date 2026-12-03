// POST /api/app/auth/refresh { refreshToken }  (React Native app, Dec 2026)
// Swaps the phone's refresh token for a fresh session, so dentists stay
// signed in until they sign out.

import { NextRequest, NextResponse } from 'next/server'
import { guardRequest } from '@/lib/apiGuards'
import { fail, refreshAppSession } from '@/lib/appApi'

export async function POST(request: NextRequest) {
  const limited = guardRequest(request, 'app-refresh', { max: 60, windowMs: 10 * 60 * 1000 })
  if (limited) return limited
  const body = await request.json().catch(() => null) as { refreshToken?: unknown } | null
  const token = typeof body?.refreshToken === 'string' ? body.refreshToken : ''
  if (!token || token.length > 4096) return fail('Please sign in again.', 401)
  const session = await refreshAppSession(token)
  if (!session) return fail('Please sign in again.', 401)
  return NextResponse.json({ session })
}
