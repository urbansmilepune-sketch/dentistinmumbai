// Server-side image loading for invoice PDFs (app bill links, Dec 2026).
// The browser version draws images through a canvas; here we fetch the bytes
// and hand jsPDF a data URL in the picture's own format (PNG or JPEG).
import { jsPDF } from 'jspdf'
import type { PdfImage } from '@/lib/pdfImage'
import type { InvoiceImageLoaders } from '@/lib/invoicePdf'
import { fetchStampDataUri } from '@/lib/clinicStampServer'

function withSize(dataUrl: string, format: 'PNG' | 'JPEG'): PdfImage | null {
  try {
    const p = new jsPDF().getImageProperties(dataUrl)
    return p.width > 0 && p.height > 0 ? { dataUrl, width: p.width, height: p.height, format } : null
  } catch {
    return null
  }
}

async function fetchImage(url: string): Promise<PdfImage | null> {
  if (!/^https:\/\//i.test(url)) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 5 * 1024 * 1024) return null
    const png = buf[0] === 0x89 && buf[1] === 0x50
    const jpg = buf[0] === 0xff && buf[1] === 0xd8
    if (!png && !jpg) return null
    const format = png ? 'PNG' : 'JPEG'
    return withSize(`data:image/${png ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`, format)
  } catch {
    return null
  }
}

export function serverInvoiceLoaders(dentistId: string): InvoiceImageLoaders {
  return {
    image: fetchImage,
    stamp: async () => {
      const uri = await fetchStampDataUri(dentistId).catch(() => null)
      return uri ? withSize(uri, 'PNG') : null
    },
  }
}
