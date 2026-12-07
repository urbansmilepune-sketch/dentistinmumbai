// GET /api/app/opinions  (React Native app, 7 Dec 2026): colleagues who asked
// this dentist for an opinion in the last 14 days, as on dentistinindia.in/opinions.
// The app replies through the website's POST /api/opinion/<token>.
import { NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { loadAskedOfMe, loadOpinion } from '@/lib/opinions'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const rows = await loadAskedOfMe(viewer.id)
  // ?token=<t>: one request in full (note, case text, photos) for the reply screen.
  const token = new URL(request.url).searchParams.get('token')
  if (token) {
    if (!rows.some(r => r.token === token)) return NextResponse.json({ error: 'This request is not for you.' }, { status: 404 })
    const v = await loadOpinion(token)
    if (!v) return NextResponse.json({ error: 'The case may have been removed.' }, { status: 404 })
    return NextResponse.json({
      token: v.token, note: v.note, expired: v.expired, repliedAt: v.repliedAt,
      asker: { name: v.asker.name, slug: v.asker.slug, photo: v.asker.photo, city: v.asker.city },
      caseTopic: v.caseTopic ? { id: v.caseTopic.id, title: v.caseTopic.title, question: v.caseTopic.question, description: v.caseTopic.description, photos: v.caseTopic.photos.map(p => p.url) } : null,
      askTopic: v.askTopic ? { id: v.askTopic.id, question: v.askTopic.question, short: v.askTopic.answer?.short || '' } : null,
    }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ items: rows }, { headers: { 'Cache-Control': 'no-store' } })
}
