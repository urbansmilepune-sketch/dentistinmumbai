// GET /api/mds/ranking  this week's college ranking (verified students only,
// colleges with 10+ verified students). Public: college names and % only.
import { NextResponse } from 'next/server'
import { collegeRanking, mdsEnabled } from '@/lib/mdsDaily'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!mdsEnabled()) return NextResponse.json({ ready: false, rows: [] })
  return NextResponse.json(await collegeRanking(), { headers: { 'Cache-Control': 'no-store' } })
}
