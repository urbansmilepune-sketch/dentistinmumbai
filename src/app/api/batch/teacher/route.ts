// POST /api/batch/teacher (6 Dec 2026, features dentists will love, round 2)
//   { teacherId, note }   "This dentist trained me": they get a thank-you alert
//   { teacherName, note } a teacher who isn't on DentistIn yet, saved by name
//   { remove: id }        take a tag off
// Max 10 teachers each.
import { NextRequest, NextResponse, after } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { addAlert } from '@/lib/networkAlerts'

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { teacherId?: string; teacherName?: string; note?: string; remove?: string } | null
  const db = adminDb()
  if (json?.remove) {
    await db.from('dentist_teachers').delete().eq('id', String(json.remove)).eq('student_id', viewer.id)
    return NextResponse.json({ ok: true })
  }
  const note = String(json?.note || '').replace(/\s+/g, ' ').trim().slice(0, 200) || null
  const teacherId = String(json?.teacherId || '')
  const teacherName = String(json?.teacherName || '').replace(/\s+/g, ' ').trim().slice(0, 80)
  if (!teacherId && teacherName.length < 3) return NextResponse.json({ error: "Type your teacher's name." }, { status: 400 })
  const { count, error: cErr } = await db.from('dentist_teachers').select('id', { count: 'exact', head: true }).eq('student_id', viewer.id)
  if (cErr) return NextResponse.json({ error: 'Teachers open after a quick update. Please try again later.' }, { status: 503 })
  if ((count ?? 0) >= 10) return NextResponse.json({ error: 'You can tag up to 10 teachers.' }, { status: 400 })
  if (teacherId) {
    if (!/^[0-9a-f-]{36}$/i.test(teacherId) || teacherId === viewer.id) return NextResponse.json({ error: 'Dentist not found.' }, { status: 400 })
    const { data: t } = await db.from('dentists').select('id, is_active, account_type').eq('id', teacherId).maybeSingle()
    if (!t || t.is_active === false || t.account_type === 'student') return NextResponse.json({ error: 'Dentist not found.' }, { status: 400 })
    const { data: blocks } = await db.from('dentist_blocks').select('blocker_id')
      .or(`and(blocker_id.eq.${viewer.id},blocked_id.eq.${teacherId}),and(blocker_id.eq.${teacherId},blocked_id.eq.${viewer.id})`).limit(1)
    if (blocks && blocks.length) return NextResponse.json({ error: 'Dentist not found.' }, { status: 400 })
    const { error } = await db.from('dentist_teachers').insert({ student_id: viewer.id, teacher_id: teacherId, note })
    if (error) {
      if (error.code === '23505') return NextResponse.json({ error: 'You already tagged this teacher.' }, { status: 400 })
      return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
    }
    after(() => addAlert({ recipientId: teacherId, actorId: viewer.id, kind: 'teacher_tag', snippet: note || undefined }))
    return NextResponse.json({ ok: true })
  }
  const { error } = await db.from('dentist_teachers').insert({ student_id: viewer.id, teacher_name: teacherName, note })
  if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
