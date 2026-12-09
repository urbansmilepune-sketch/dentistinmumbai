// Saving or sharing posted photos and share cards (9 Dec 2026).
//
// Every posted photo the dentist saves or shares from the app comes with the
// dentistIN mark and a link back in the corner (server: src/lib/photoMark.tsx).
// The phone's share sheet has Save Image, WhatsApp, Instagram and the rest.
import { Alert } from 'react-native'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { API_URL } from './config'
import { authHeaders } from './api'

async function download(url: string, name: string, headers: Record<string, string>): Promise<string> {
  const file = new File(Paths.cache, name)
  if (file.exists) file.delete()
  const got = await File.downloadFileAsync(url, file, { headers, idempotent: true })
  return got.uri
}

/** src: case:<photo id>, post:<post id>:<n>, cpost:<post id>:<n> or contest:<entry id>. */
export async function shareMarkedPhoto(src: string): Promise<void> {
  try {
    const name = `dentistin-${src.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png`
    const uri = await download(`${API_URL}/api/app/photo-mark?src=${encodeURIComponent(src)}`, name, await authHeaders())
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Save or Share Photo' })
  } catch (e) {
    Alert.alert('Could not prepare the photo', (e as Error)?.message || 'Please try again.')
  }
}

/** A share card picture (already carries the dentistIN logo, link and QR code). */
export async function shareCardPicture(url: string, name: string): Promise<boolean> {
  try {
    const uri = await download(url, `${name}.png`, { 'X-DentistIn-App': 'native' })
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share' })
    return true
  } catch {
    return false
  }
}
