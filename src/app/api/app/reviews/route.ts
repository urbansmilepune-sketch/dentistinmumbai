// GET /api/app/reviews  (React Native app, Dec 2026)
// The clinic's patient reviews (live and being checked) with the rating, the
// same list as the dashboard's Reviews page. Replies use the existing
// PATCH /api/dentist/reviews/[id]; "Ask for a review" uses the existing
// POST /api/dentist/review-requests.
import { NextRequest, NextResponse } from 'next/server'
import { appMember, fail, serviceDb } from '@/lib/appApi'
import { getCityBySlug } from '@/config/cities'

export const dynamic = 'force-dynamic'

type Row = { id: string; patient_name: string | null; rating: number; review_text: string | null; treatment: string | null; status: string; created_at: string; tags?: string[] | null; verified_visit?: boolean | null; dentist_reply?: string | null }

export async function GET(request: NextRequest) {
  const db = serviceDb()
  // Clinic team too (6 Dec 2026), like the dashboard's Patient Reviews page.
  const me = await appMember(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const { data: d } = await db.from('dentists').select('avg_rating, city, slug').eq('id', me.id).maybeSingle()
  const base = 'id, patient_name, rating, review_text, treatment, status, created_at'
  const q = (cols: string) => db.from('reviews').select(cols)
    .eq('dentist_id', me.id).in('status', ['approved', 'pending']).order('created_at', { ascending: false }).limit(200)
  let { data, error } = await q(`${base}, tags, verified_visit, dentist_reply`)
  // Newer columns not added on this database: show the reviews without them.
  if (error) ({ data, error } = await q(base))
  if (error) return fail('Could not load reviews. Please try again.', 500)
  const rows = (data || []) as unknown as Row[]
  const live = rows.filter(r => r.status === 'approved')
  const avg = Number(d?.avg_rating) || (live.length ? live.reduce((s, r) => s + r.rating, 0) / live.length : 0)
  const profileUrl = d?.slug ? `https://${getCityBySlug(d.city).domain}/dentist/${d.slug}#reviews` : null
  return NextResponse.json({
    // Reception can read and ask for reviews but not reply (same as the website).
    canReply: me.role !== 'reception',
    avg, live: live.length, waiting: rows.length - live.length, profileUrl,
    reviews: rows.map(r => ({
      id: r.id, name: r.patient_name || 'Verified Patient', rating: r.rating, text: r.review_text, treatment: r.treatment,
      live: r.status === 'approved', date: r.created_at.slice(0, 10), tags: r.tags || [], verified: !!r.verified_visit,
      reply: r.dentist_reply ?? null,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
