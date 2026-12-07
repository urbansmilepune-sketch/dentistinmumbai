// GET /api/app/account  (React Native app, 7 Dec 2026): Account Settings, as
// on dentistinindia.in/account: my email and the dentists I blocked.
// Unblock uses DELETE /api/dentist-blocks { dentistId }.
import { NextResponse } from 'next/server'
import { adminDb, cityNameOf, getViewerDentist } from '@/lib/national'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { data, error } = await adminDb().from('dentist_blocks')
    .select('blocked_id, created_at, dentist:blocked_id(name, slug, city)')
    .eq('blocker_id', viewer.id).order('created_at', { ascending: false }).limit(200)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blocked = (error ? [] : (data || []) as any[]).map(r => ({
    id: r.blocked_id as string, name: (r.dentist?.name as string) || 'Dentist', city: cityNameOf(r.dentist?.city),
  }))
  return NextResponse.json({ name: viewer.name, email: viewer.email, blocked }, { headers: { 'Cache-Control': 'no-store' } })
}
