// GET  /api/student-id  the signed-in student's college ID status
// POST /api/student-id  multipart { file, college? }: upload the college ID card
// (12 Dec 2026). The card is stored privately; only Admin sees it. Works with
// the website cookie and the app's Bearer token (getViewerDentist).
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { loadStudentIdInfo, submitStudentId } from '@/lib/colleges'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  return NextResponse.json(await loadStudentIdInfo(viewer.id), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'Add a photo of your college ID card.' }, { status: 400 }) }
  const file = form.get('file')
  const college = form.get('college')
  const res = await submitStudentId(viewer.id, file as File, typeof college === 'string' ? college : null)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ ok: true, info: await loadStudentIdInfo(viewer.id) })
}
