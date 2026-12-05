// POST /api/contests/upload  one photo for Dental Photo of the Month
// (form field "file"). Returns the Cloudinary URL to send with
// POST /api/contests/enter. Verified dentists only; no DB write here.
import { v2 as cloudinary } from 'cloudinary'
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { contestsEnabled, eligibilityOf } from '@/lib/contests'

export const maxDuration = 60

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})

const MAX_SIZE = 10 * 1024 * 1024

export async function POST(request: NextRequest) {
  if (!contestsEnabled()) return NextResponse.json({ error: 'Contests open soon.' }, { status: 503 })
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const el = await eligibilityOf(viewer.id)
  if (!el.canEnter) return NextResponse.json({ error: el.missing || 'You can’t enter yet.' }, { status: 403 })

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'No photo' }, { status: 400 })
  if (!file.type.startsWith('image/')) return NextResponse.json({ error: 'File must be a photo' }, { status: 400 })
  if (file.size > MAX_SIZE) return NextResponse.json({ error: 'Photo too large (10 MB max)' }, { status: 400 })
  try {
    const dataUri = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}`
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: `contests/${viewer.id}`,
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 1600, crop: 'limit' }],
      quality: 'auto:good',
      fetch_format: 'auto',
    })
    return NextResponse.json({ success: true, url: result.secure_url })
  } catch (err) {
    return NextResponse.json({ error: `Upload failed: ${(err as Error)?.message ?? 'unknown'}` }, { status: 500 })
  }
}
