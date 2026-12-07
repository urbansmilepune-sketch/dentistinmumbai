// GET /api/app/batch  (React Native app, 7 Dec 2026): My Batch, as on
// dentistinindia.in/batch: my college and BDS year, batchmates and college
// mates (with whether I follow them), my teachers and who I trained, and the
// invite text. Writes use /api/batch/profile and /api/batch/teacher.
import { NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { collegeSuggestions, loadBatch, loadTeacherTags } from '@/lib/batch'
import { getOrCreateInviteCode } from '@/lib/invites'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const { data: me } = await db.from('dentists').select('college, graduation_year').eq('id', viewer.id).maybeSingle()
  const college = (me?.college as string | null) || null
  const year = (me?.graduation_year as number | null) ?? null
  const [batch, suggestions, tags, code] = await Promise.all([
    loadBatch({ id: viewer.id, college, year }, db),
    collegeSuggestions(db),
    loadTeacherTags(viewer.id, db),
    getOrCreateInviteCode(viewer.id).catch(() => null),
  ])
  const ids = [...batch.batchmates, ...batch.collegeMates].map(p => p.id)
  const { data: f } = ids.length
    ? await db.from('dentist_follows').select('following_id').eq('follower_id', viewer.id).in('following_id', ids)
    : { data: [] as Array<{ following_id: string }> }
  const following = new Set(((f || []) as Array<{ following_id: string }>).map(r => r.following_id))
  const inviteUrl = code ? `https://dentistinindia.in/invite/${code}` : 'https://dentistinindia.in/for-dentists'
  const mark = <T extends { id: string }>(p: T) => ({ ...p, following: following.has(p.id) })
  return NextResponse.json({
    college, year, suggestions,
    batchmates: batch.batchmates.map(mark), collegeMates: batch.collegeMates.map(mark),
    teachersEnabled: tags.enabled, myTeachers: tags.myTeachers, trained: tags.trained,
    shareText: `I'm on DentistIn, the network for dentists across India.${college ? ` Looking for everyone from ${college}${year ? `, batch of ${year}` : ''}.` : ''} Join here and find our batch: ${inviteUrl}`,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
