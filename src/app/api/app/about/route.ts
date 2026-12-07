// GET/PATCH /api/app/about  (React Native app, 7 Dec 2026): Edit My Profile
// for every dentist, students and no-clinic dentists included. Same three
// fields as the website's /professional/me/edit: professional bio,
// courses/talks/publications and hospital affiliations.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

function cap(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { data, error } = await db.from('dentists').select('bio, professional_bio, publications, hospital_affiliations').eq('id', me.id).maybeSingle()
  if (error || !data) return fail('Could not load your profile.', 500)
  return NextResponse.json({
    bio: data.professional_bio || data.bio || '',
    publications: data.publications || '',
    hospitalAffiliations: data.hospital_affiliations || '',
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const json = await request.json().catch(() => null) as { bio?: unknown; publications?: unknown; hospitalAffiliations?: unknown } | null
  if (!json) return fail('Nothing to save.', 400)
  const update: Record<'professional_bio' | 'publications' | 'hospital_affiliations', string | null> = {
    professional_bio: cap(json.bio, 4000),
    publications: cap(json.publications, 4000),
    hospital_affiliations: cap(json.hospitalAffiliations, 4000),
  }
  const { error } = await db.from('dentists').update(update).eq('id', me.id)
  if (error) return fail('Could not save. Please try again.', 500)
  return NextResponse.json({ ok: true })
}
