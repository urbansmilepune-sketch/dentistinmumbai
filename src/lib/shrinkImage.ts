'use client'

// Shrinks a phone photo before upload (1 Dec 2026, store app): a 4-8 MB
// camera photo becomes ~300-600 KB, so uploads finish on clinic Wi-Fi.
// Long side capped at 2000 px (the server caps again at 1600/1800), JPEG
// 0.85. Anything the browser can't decode (e.g. some HEIC) is sent as is.

const MAX_SIDE = 2000
const SKIP_BELOW = 1.2 * 1024 * 1024

export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < SKIP_BELOW) return file
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close?.()
    const blob: Blob | null = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() })
  } catch {
    return file
  }
}
