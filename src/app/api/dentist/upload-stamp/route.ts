// POST /api/dentist/upload-stamp — clinic stamp upload for the dashboard
// Clinic Branding section. DELETE removes it.
//
// The browser does the crop / white-background removal on a canvas and sends
// a transparent PNG. We store it in Cloudinary as an `authenticated` asset
// (see src/lib/clinicStampServer.ts): there is no public link to the stamp.
// dentists.stamp_updated_at marks that a stamp exists (null = none).
//
// Owner only (getDentistOwner): invited staff can print documents with the
// stamp but cannot change it.
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getDentistOwner } from '@/lib/dentistSession'
import { cloudinary, stampPublicId } from '@/lib/clinicStampServer'

const MAX_SIZE = 2 * 1024 * 1024 // 2 MB
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp']

async function setStampColumn(dentistId: string, value: string | null) {
  const supabase = await createClient()
  const { data: rows, error } = await supabase
    .from('dentists')
    .update({ stamp_updated_at: value })
    .eq('id', dentistId)
    .select('id')
  if (error) return `Save failed: ${error.message}`
  if (!rows || rows.length === 0) return 'Save failed — row not updated.'
  return null
}

export async function POST(request: NextRequest) {
  const dentist = await getDentistOwner()
  if (!dentist) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form payload' }, { status: 400 })
  }

  const file = formData.get('file') as File | null
  if (!file)                              return NextResponse.json({ error: 'No file provided' }, { status: 400 })
  if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: 'Stamp must be a PNG, JPEG or WebP image' }, { status: 400 })
  if (file.size > MAX_SIZE)               return NextResponse.json({ error: 'Stamp too large. Max 2MB.' }, { status: 400 })

  try {
    const ab = await file.arrayBuffer()
    const dataUri = `data:${file.type};base64,${Buffer.from(ab).toString('base64')}`
    await cloudinary.uploader.upload(dataUri, {
      public_id: stampPublicId(dentist.id),
      type: 'authenticated',
      resource_type: 'image',
      overwrite: true,
      invalidate: true,
      allowed_formats: ['png', 'jpg', 'jpeg', 'webp'],
      // Keep the whole stamp inside 600×600 and store as PNG so the
      // transparent background survives.
      transformation: [{ width: 600, height: 600, crop: 'limit' }],
      format: 'png',
    })

    const now = new Date().toISOString()
    const err = await setStampColumn(dentist.id, now)
    if (err) return NextResponse.json({ error: err }, { status: 500 })
    return NextResponse.json({ ok: true, stamp_updated_at: now })
  } catch (err: unknown) {
    return NextResponse.json({ error: `Upload failed: ${err instanceof Error ? err.message : 'unknown'}` }, { status: 500 })
  }
}

export async function DELETE() {
  const dentist = await getDentistOwner()
  if (!dentist) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Clear the column first: once it is null no document prints the stamp,
  // even if the Cloudinary delete below fails.
  const err = await setStampColumn(dentist.id, null)
  if (err) return NextResponse.json({ error: err }, { status: 500 })
  try {
    await cloudinary.uploader.destroy(stampPublicId(dentist.id), { type: 'authenticated', resource_type: 'image', invalidate: true })
  } catch (e) {
    console.warn('Stamp delete on Cloudinary failed (column already cleared):', e)
  }
  return NextResponse.json({ ok: true })
}
