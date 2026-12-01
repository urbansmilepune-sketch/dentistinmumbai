// POST /api/consultants/upload — one X-ray or photo for a consultant request.
// Returns the Cloudinary URL; the request form sends it with the request.
// Only the two dentists on the request see it (/consultants/requests).
import { v2 as cloudinary } from 'cloudinary'
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})

const MAX_SIZE = 10 * 1024 * 1024

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer || !viewer.is_active) return NextResponse.json({ error: 'Please sign in as a dentist.' }, { status: 401 })
  const form = await request.formData().catch(() => null)
  const file = form?.get('file') as File | null
  if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 })
  if (!file.type.startsWith('image/')) return NextResponse.json({ error: 'Please choose a photo (JPG or PNG).' }, { status: 400 })
  if (file.size > MAX_SIZE) return NextResponse.json({ error: 'Photo too large (10 MB max).' }, { status: 400 })
  try {
    const dataUri = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}`
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: `consultant-requests/${viewer.id}`,
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 1800, crop: 'limit' }],
      quality: 'auto:good',
    })
    return NextResponse.json({ ok: true, url: result.secure_url })
  } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
    console.error('[consultants/upload]', err?.message)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 })
  }
}
