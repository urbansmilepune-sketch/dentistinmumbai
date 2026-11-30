// Server-only helpers for the clinic stamp (dashboard → Clinic Branding).
//
// Unlike the logo and signature (public Cloudinary URLs), the stamp is a
// legal mark: a stamp + signature is enough to forge a prescription. So it is
// uploaded with Cloudinary `type: 'authenticated'` — the asset can only be
// fetched through a URL signed with our API secret, never through a plain
// link. The server fetches it and hands it out only (a) embedded inside a
// document it renders, or (b) through /api/dentist/stamp-image to a signed-in
// owner/staff of that same clinic.
//
// The public_id is derived from the dentist id, so the DB only stores
// dentists.stamp_updated_at (null = no stamp).
import { v2 as cloudinary } from 'cloudinary'

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
})

export { cloudinary }

export function stampPublicId(dentistId: string): string {
  return `dentistin/stamps/${dentistId}/stamp`
}

function signedStampUrl(dentistId: string): string {
  return cloudinary.url(stampPublicId(dentistId), {
    type: 'authenticated',
    sign_url: true,
    secure: true,
    resource_type: 'image',
    format: 'png',
  })
}

// Fetches the stamp PNG bytes, or null if missing/unreachable. Callers must
// have already checked that the requester may see this clinic's stamp.
export async function fetchStampBytes(dentistId: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(signedStampUrl(dentistId), { cache: 'no-store' })
    if (!res.ok) return null
    return await res.arrayBuffer()
  } catch {
    return null
  }
}

export async function fetchStampDataUri(dentistId: string): Promise<string | null> {
  const bytes = await fetchStampBytes(dentistId)
  if (!bytes) return null
  return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
}
