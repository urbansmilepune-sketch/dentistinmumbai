// Vercel cron, every 2 minutes: sends queued Admin > Messages rows
// (big sends, scheduled sends, and ones that waited for 9 AM IST).
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { processQueue } from '@/lib/adminMessages'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const r = await processQueue(db, { budgetMs: 45000 }).catch(err => ({ error: String(err?.message || err) }))
  return NextResponse.json({ success: true, ...r })
}
