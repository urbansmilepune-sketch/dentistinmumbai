// Pick a photo (camera or gallery), shrink it, and upload it through the
// website's /api/cloudinary/upload (profile, cover or a gallery section).
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { api } from './api'

const MAX_SIDE = 1600

/** Returns a local JPEG uri, or null if the dentist cancelled or said no. */
export async function pickPhoto(from: 'camera' | 'library', square = false, maxSide = MAX_SIDE): Promise<string | null> {
  const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) throw new Error(from === 'camera' ? 'Allow the camera in your phone settings to take a photo.' : 'Allow photos in your phone settings to pick one.')
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsEditing: square, aspect: square ? [1, 1] : undefined }
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
  const a = r.canceled ? null : r.assets?.[0]
  if (!a) return null
  try {
    const ctx = ImageManipulator.manipulate(a.uri)
    if ((a.width ?? 0) > maxSide || (a.height ?? 0) > maxSide) ctx.resize((a.width ?? 0) >= (a.height ?? 0) ? { width: maxSide } : { height: maxSide })
    const img = await ctx.renderAsync()
    return (await img.saveAsync({ compress: 0.82, format: SaveFormat.JPEG })).uri
  } catch {
    return a.uri
  }
}

export async function uploadClinicPhoto(uri: string, type: 'profile' | 'cover' | 'gallery', category?: string): Promise<{ url?: string; photo?: { id: string; url: string; category: string } }> {
  const form = new FormData()
  form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob)
  form.append('type', type)
  if (category) form.append('category', category)
  return api('/api/cloudinary/upload', { method: 'POST', body: form })
}

/** Clinic logo, digital signature or stamp, through the dashboard's own
 * upload routes (printed on prescriptions and bills). 4 Dec 2026. */
export async function uploadBranding(kind: 'logo' | 'signature' | 'stamp', uri: string): Promise<void> {
  const form = new FormData()
  form.append('file', { uri, name: `${kind}.jpg`, type: 'image/jpeg' } as unknown as Blob)
  await api(`/api/dentist/upload-${kind}`, { method: 'POST', body: form })
}

/** A patient X-ray or photo (Phase 2, Dec 2026): uploaded through the same
 *  route the dashboard's X-Rays & Photos vault uses; the app then saves it
 *  to the patient's file with /api/app/patients/[id]/images. */
export async function uploadPatientImage(uri: string): Promise<{ url: string; publicId: string | null }> {
  const form = new FormData()
  form.append('file', { uri, name: 'patient.jpg', type: 'image/jpeg' } as unknown as Blob)
  form.append('type', 'patient_photo')
  const r = await api<{ url?: string; publicId?: string }>('/api/cloudinary/upload', { method: 'POST', body: form })
  if (!r.url) throw new Error('The upload did not finish. Please try again.')
  return { url: r.url, publicId: r.publicId || null }
}
