import { NextResponse } from 'next/server'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { casePath, uuidRangeForShortId } from '@/lib/caseSlug'
import { adminDb } from '@/lib/national'

// Short case link printed on share cards (9 Dec 2026):
// dentistinindia.in/case/<first 8 of the case id>, also the QR code target.
// Sends the visitor on to the readable case URL and keeps ?ref= (the
// sharer's invite code), so a dentist who joins from it counts for them.
// Only approved cases resolve; anything else goes to the case library, so
// a pending case can't be found by guessing codes.

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const ref = new URL(req.url).searchParams.get('ref')
  const keep = ref && /^[A-Za-z0-9_-]{2,64}$/.test(ref) ? `?ref=${encodeURIComponent(ref)}` : ''
  let path = '/cases'
  const short = /^[0-9a-f]{8}$/i.test(code) ? code.toLowerCase() : null
  if (short) {
    try {
      const { from, to } = uuidRangeForShortId(short)
      const { data } = await adminDb().from('cases')
        .select('id, title, status, dentists!dentist_id(city)')
        .gte('id', from).lte('id', to).eq('status', 'approved').limit(2)
      const rows = (data || []) as unknown as Array<{ id: string; title: string; dentists: { city: string | null } | null }>
      if (rows.length === 1) path = casePath({ id: rows[0].id, title: rows[0].title, city: rows[0].dentists?.city })
    } catch (e) {
      console.error('[case short link] lookup failed', e)
    }
  }
  return NextResponse.redirect(`${NATIONAL_ORIGIN}${path}${keep}`, 307)
}
