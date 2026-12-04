// Client-side helpers for putting images into jsPDF documents.

// Load an image URL into a PNG data URL plus its natural size so jsPDF can
// embed it with a known format and a correct aspect ratio.
// crossOrigin='anonymous' keeps the canvas untainted — Cloudinary delivery
// sends Access-Control-Allow-Origin, so toDataURL won't throw; same-origin
// URLs (the clinic stamp route) still send the session cookie. Resolves null
// on any failure so a flaky image never blocks a download.
export function loadImageData(url: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) { resolve(null); return }
        ctx.drawImage(img, 0, 0)
        resolve({ dataUrl: canvas.toDataURL('image/png'), width: img.naturalWidth, height: img.naturalHeight })
      } catch { resolve(null) }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

export type PdfImage = { dataUrl: string; width: number; height: number; format?: 'PNG' | 'JPEG' }

// The clinic stamp is private (see src/lib/clinicStampServer.ts); the browser
// can only get it from this same-origin route while signed in to that clinic.
// stamp_updated_at doubles as the "has a stamp" flag and a cache-buster.
export function stampImageSrc(stampUpdatedAt: string | null | undefined): string | null {
  if (!stampUpdatedAt) return null
  return `/api/dentist/stamp-image?v=${encodeURIComponent(stampUpdatedAt)}`
}

export async function loadStampImage(stampUpdatedAt: string | null | undefined): Promise<PdfImage | null> {
  const src = stampImageSrc(stampUpdatedAt)
  return src ? loadImageData(src) : null
}

// Fit an image inside a max box, keeping its aspect ratio.
export function fitImage(img: PdfImage, maxW: number, maxH: number): { w: number; h: number } {
  let h = maxH
  let w = (img.width / img.height) * h
  if (w > maxW) { w = maxW; h = (img.height / img.width) * w }
  return { w, h }
}
