// Pick a photo (camera or gallery), shrink it, and upload it through the
// website's /api/cloudinary/upload (profile, cover or a gallery section).
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { api } from './api'

const MAX_SIDE = 1600

/** Returns a local JPEG uri, or null if the dentist cancelled or said no. */
export async function pickPhoto(from: 'camera' | 'library', square = false): Promise<string | null> {
  const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) throw new Error(from === 'camera' ? 'Allow the camera in your phone settings to take a photo.' : 'Allow photos in your phone settings to pick one.')
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsEditing: square, aspect: square ? [1, 1] : undefined }
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
  const a = r.canceled ? null : r.assets?.[0]
  if (!a) return null
  try {
    const ctx = ImageManipulator.manipulate(a.uri)
    if ((a.width ?? 0) > MAX_SIDE || (a.height ?? 0) > MAX_SIDE) ctx.resize((a.width ?? 0) >= (a.height ?? 0) ? { width: MAX_SIDE } : { height: MAX_SIDE })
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
