// Admin "Cover eyes" on a case photo (1 Dec 2026, case-photo-privacy mockup).
//
//   GET  ?photo_id=...                      → { url, original, boxes }
//   POST form-data { photo_id, file, boxes } → saves the covered copy
//   POST json { photo_id, action: 'restore' } → puts the original back
//
// Non-destructive: the first time a photo is covered, its original URL is
// kept in case_photo_archive (server-only table, never readable with the
// public key). The covered copy is drawn in the browser from the ORIGINAL
// with the black bars, uploaded to Cloudinary here, and case_photos.url is
// pointed at it, so the case page, feed and expert profile all show the
// covered copy. Re-editing always starts again from the original.
// Needs the SQL in case-photo-privacy/2-run-in-supabase.sql.

import { v2 as cloudinary } from 'cloudinary'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
})

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

const MAX_SIZE = 12 * 1024 * 1024
const SQL_HINT = 'Run case-photo-privacy/2-run-in-supabase.sql first.'

async function assertAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return false
  const { data: row } = await admin
    .from('admin_users').select('id').ilike('email', user.email).maybeSingle()
  return !!row
}

type Box = { x: number; y: number; w: number; h: number }

function cleanBoxes(raw: unknown): Box[] {
  if (!Array.isArray(raw)) return []
  const n = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0))
  return raw.slice(0, 10).map((b: any) => ({ x: n(b?.x), y: n(b?.y), w: n(b?.w), h: n(b?.h) })).filter(b => b.w > 0 && b.h > 0)
}

/** The archived original for a photo (earliest 'covered' row), or null. */
async function originalOf(photoId: string) {
  const { data, error } = await admin
    .from('case_photo_archive')
    .select('id, url, boxes')
    .eq('photo_id', photoId).eq('reason', 'covered')
    .order('created_at', { ascending: true })
    .limit(1)
  if (error) return { error: error.message, row: null as null | { id: string; url: string; boxes: unknown } }
  return { error: null, row: (data?.[0] as { id: string; url: string; boxes: unknown } | undefined) ?? null }
}

export async function GET(request: NextRequest) {
  if (!(await assertAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const photoId = request.nextUrl.searchParams.get('photo_id') || ''
  const { data: photo } = await admin.from('case_photos').select('id, url').eq('id', photoId).maybeSingle()
  if (!photo) return NextResponse.json({ error: 'Photo not found' }, { status: 404 })
  const orig = await originalOf(photoId)
  if (orig.error) return NextResponse.json({ error: SQL_HINT }, { status: 500 })
  const covered = !!orig.row && orig.row.url !== photo.url
  return NextResponse.json({
    url: photo.url,
    original: orig.row?.url ?? photo.url,
    boxes: covered ? cleanBoxes(orig.row?.boxes) : [],
    covered,
  })
}

export async function POST(request: NextRequest) {
  if (!(await assertAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // ── Restore the original ─────────────────────────────────────────────
  if ((request.headers.get('content-type') || '').includes('application/json')) {
    const body = await request.json().catch(() => ({}))
    if (body?.action !== 'restore' || !body?.photo_id) return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    const photoId = String(body.photo_id)
    const orig = await originalOf(photoId)
    if (orig.error) return NextResponse.json({ error: SQL_HINT }, { status: 500 })
    if (!orig.row) return NextResponse.json({ error: 'This photo has no covered copy' }, { status: 400 })
    const { error } = await admin.from('case_photos').update({ url: orig.row.url }).eq('id', photoId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    await admin.from('case_photo_archive').update({ boxes: null }).eq('id', orig.row.id)
    return NextResponse.json({ success: true, url: orig.row.url })
  }

  // ── Save a covered copy ──────────────────────────────────────────────
  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'Invalid form payload' }, { status: 400 }) }
  const photoId = String(form.get('photo_id') || '')
  const file = form.get('file') as File | null
  let boxes: Box[] = []
  try { boxes = cleanBoxes(JSON.parse(String(form.get('boxes') || '[]'))) } catch { /* empty */ }
  if (!file || !file.type.startsWith('image/')) return NextResponse.json({ error: 'No image' }, { status: 400 })
  if (file.size > MAX_SIZE) return NextResponse.json({ error: 'Image too large' }, { status: 400 })
  if (!boxes.length) return NextResponse.json({ error: 'Add at least one bar' }, { status: 400 })

  const { data: photo } = await admin.from('case_photos').select('id, url, case_id').eq('id', photoId).maybeSingle()
  if (!photo) return NextResponse.json({ error: 'Photo not found' }, { status: 404 })

  // Keep the original before anything changes.
  const orig = await originalOf(photoId)
  if (orig.error) return NextResponse.json({ error: SQL_HINT }, { status: 500 })
  let archiveId = orig.row?.id ?? null
  if (!archiveId) {
    const { data: ins, error } = await admin.from('case_photo_archive')
      .insert({ photo_id: photo.id, case_id: photo.case_id, url: photo.url, reason: 'covered', boxes })
      .select('id').single()
    if (error || !ins) return NextResponse.json({ error: error?.message || SQL_HINT }, { status: 500 })
    archiveId = ins.id as string
  }

  let url: string
  try {
    const ab = await file.arrayBuffer()
    const dataUri = `data:${file.type};base64,${Buffer.from(ab).toString('base64')}`
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: `cases/covered/${photo.case_id}`,
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      quality: 'auto:good',
    })
    url = result.secure_url
  } catch (err: any) {
    return NextResponse.json({ error: `Upload failed: ${err?.message ?? 'unknown'}` }, { status: 500 })
  }

  const { error: upErr } = await admin.from('case_photos').update({ url }).eq('id', photo.id)
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })
  await admin.from('case_photo_archive').update({ boxes }).eq('id', archiveId)
  return NextResponse.json({ success: true, url })
}
