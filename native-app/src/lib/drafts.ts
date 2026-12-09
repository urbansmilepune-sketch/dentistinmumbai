// Case drafts kept on the phone, so a case can be started with no signal
// (in the clinic basement) and published later. Photos are shrunk to 1600 px
// and copied into the app's own folder, so the phone's cleanup can't remove
// them. Uploaded photo URLs are remembered, so a retry never uploads twice.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Directory, File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { api } from './api'

export type PhotoKind = 'before' | 'after' | 'xray_before' | 'xray_after'
export interface DraftPhoto { uri: string; kind: PhotoKind; url?: string }
export interface Draft {
  id: string
  updatedAt: number
  title: string
  specialty: string
  question: string
  description: string
  consent: boolean
  discussion: boolean
  photos: DraftPhoto[]
  /** Dental students: the faculty member who guided the case (3 Dec 2026). */
  guidedBy?: string
  guideDept?: string
  /** Tag Colleagues (9 Dec 2026): colleagues tagged on the case. */
  tagged?: Array<{ id: string; name: string; slug?: string }>
  /** Video link (9 Dec 2026): YouTube / Instagram Reel, and its privacy tick. */
  videoUrl?: string
  videoConsent?: boolean
}

const KEY = 'dentistin.drafts.v1'
const MAX_SIDE = 1600

export function newDraft(): Draft {
  return {
    id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: Date.now(), title: '', specialty: '', question: '', description: '',
    consent: false, discussion: true, photos: [],
  }
}

async function readAll(): Promise<Draft[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Draft[]) : []
  } catch { return [] }
}
async function writeAll(list: Draft[]) { await AsyncStorage.setItem(KEY, JSON.stringify(list)) }

export async function listDrafts(): Promise<Draft[]> {
  return (await readAll()).sort((a, b) => b.updatedAt - a.updatedAt)
}
export async function getDraft(id: string): Promise<Draft | null> {
  return (await readAll()).find(d => d.id === id) ?? null
}
export function isEmpty(d: Draft): boolean {
  return !d.title.trim() && !d.question.trim() && !d.description.trim() && d.photos.length === 0
}
export async function saveDraft(d: Draft): Promise<void> {
  const list = (await readAll()).filter(x => x.id !== d.id)
  if (!isEmpty(d)) list.push({ ...d, updatedAt: Date.now() })
  await writeAll(list)
}
export async function deleteDraft(id: string, keepFiles = false): Promise<void> {
  const list = await readAll()
  const d = list.find(x => x.id === id)
  await writeAll(list.filter(x => x.id !== id))
  if (d && !keepFiles) d.photos.forEach(p => removePhotoFile(p.uri))
}

function draftsDir(): Directory {
  const dir = new Directory(Paths.document, 'drafts')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

/** Shrinks a picked photo and stores it with the drafts. Returns its file uri. */
export async function keepPhoto(src: string, width?: number, height?: number): Promise<string> {
  let uri = src
  try {
    const ctx = ImageManipulator.manipulate(src)
    if ((width ?? 0) > MAX_SIDE || (height ?? 0) > MAX_SIDE) {
      ctx.resize((width ?? 0) >= (height ?? 0) ? { width: MAX_SIDE } : { height: MAX_SIDE })
    }
    const img = await ctx.renderAsync()
    uri = (await img.saveAsync({ compress: 0.82, format: SaveFormat.JPEG })).uri
  } catch {
    // Keep the original if the phone can't resize it.
  }
  const dest = new File(draftsDir(), `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.jpg`)
  await new File(uri).copy(dest)
  return dest.uri
}

export function removePhotoFile(uri: string) {
  try { const f = new File(uri); if (f.exists) f.delete() } catch { /* already gone */ }
}

async function uploadPhoto(p: DraftPhoto): Promise<string> {
  const form = new FormData()
  form.append('file', { uri: p.uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob)
  form.append('kind', p.kind)
  const r = await api<{ url: string }>('/api/cases/upload-photo', { method: 'POST', body: form })
  return r.url
}

/**
 * Uploads the photos (skipping ones already sent), then creates the case.
 * onProgress gets "Uploading photo 2 of 4" style text. Keeps the draft
 * up to date as photos go up, so a lost connection loses nothing.
 */
export async function publishDraft(d: Draft, onProgress: (text: string) => void): Promise<{ caseId: string; status: string }> {
  const photos = [...d.photos]
  for (let i = 0; i < photos.length; i++) {
    if (photos[i].url) continue
    onProgress(`Uploading photo ${i + 1} of ${photos.length}`)
    photos[i] = { ...photos[i], url: await uploadPhoto(photos[i]) }
    await saveDraft({ ...d, photos })
  }
  onProgress('Posting your case')
  const r = await api<{ case_id: string; status: string }>('/api/cases', {
    method: 'POST',
    body: JSON.stringify({
      title: d.title.trim(),
      specialty: d.specialty,
      question: d.question.trim() || null,
      description: d.description.trim() || null,
      ...(d.guidedBy ? { guided_by: d.guidedBy.trim(), guide_department: (d.guideDept || '').trim() } : {}),
      discussion_enabled: d.discussion,
      patient_consent: d.consent,
      tagged_ids: (d.tagged || []).map(p => p.id),
      ...((d.videoUrl || '').trim() ? { video_url: (d.videoUrl || '').trim(), video_consent: !!d.videoConsent } : {}),
      complexity: 1,
      photos: photos.map((p, i) => ({ url: p.url, kind: p.kind, display_order: i })),
    }),
  })
  await deleteDraft(d.id)
  return { caseId: r.case_id, status: r.status }
}
