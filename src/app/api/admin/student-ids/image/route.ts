// GET /api/admin/student-ids/image?id=<dentist id>  the college ID card photo,
// for Admin only (12 Dec 2026). The image is a private Cloudinary asset; this
// route fetches it with a signed URL and never exposes that URL.
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { fetchStudentIdImage } from '@/lib/colleges'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = String(request.nextUrl.searchParams.get('id') || '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id.' }, { status: 400 })
  const bytes = await fetchStudentIdImage(id)
  if (!bytes) return NextResponse.json({ error: 'No card uploaded.' }, { status: 404 })
  return new NextResponse(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' } })
}
