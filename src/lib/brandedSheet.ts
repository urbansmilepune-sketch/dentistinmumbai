// Branded patient sheet drawn in the browser (6 Dec 2026): patient leaflets
// and consent forms, with the clinic's logo, name and phone, as a JPG or PDF.
//
// Drawn on a <canvas> in the browser, not on the server, because the server
// image renderer (next/og) cannot join Indian-script letters correctly
// (matras and conjuncts come out broken). The browser shapes them properly.
// Fonts are served from /fonts/leaflet (Inter + Noto Sans, OFL).
// Client-only: call these from event handlers or effects.

export type SheetScript = 'latin' | 'devanagari' | 'kannada' | 'telugu' | 'tamil' | 'bengali' | 'gurmukhi'

export interface SheetClinic { name: string; doctor: string | null; phone: string | null; address: string | null; logo: string | null }

export interface SheetContent {
  title: string
  intro?: string
  /** Numbered lines. */
  points?: string[]
  /** Plain paragraphs (consent text). */
  paragraphs?: string[]
  /** Highlighted box (when to call us). */
  callout?: string
  /** Lines above the footer, e.g. signature lines for a consent form. */
  signLines?: string[]
  contactLabel: string
}

const W = 1080
const PAD = 72
const INK = '#0F1923'
const BLUE = '#1877F2'
const FONT_BASE = '/fonts/leaflet'

const loaded = new Map<string, Promise<void>>()

function loadFace(family: string, file: string, weight: string): Promise<void> {
  const id = `${family}:${weight}`
  if (!loaded.has(id)) {
    const face = new FontFace(family, `url(${FONT_BASE}/${file}-${weight}.woff2)`, { weight })
    loaded.set(id, face.load().then(f => { document.fonts.add(f) }).catch(() => { loaded.delete(id) }))
  }
  return loaded.get(id)!
}

async function loadSheetFonts(script: SheetScript): Promise<void> {
  const jobs = [loadFace('SheetLatin', 'inter', '400'), loadFace('SheetLatin', 'inter', '700')]
  if (script !== 'latin') jobs.push(loadFace('SheetScript', script, '400'), loadFace('SheetScript', script, '700'))
  await Promise.all(jobs)
}

const font = (weight: 400 | 700, size: number) => `${weight} ${size}px SheetLatin, SheetScript, sans-serif`

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    let line = ''
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (ctx.measureText(next).width <= width || !line) line = next
      else { out.push(line); line = w }
    }
    out.push(line)
  }
  return out
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

type Op = (ctx: CanvasRenderingContext2D) => void

/** Draws the sheet and returns the canvas (1080 px wide, height to fit). */
export async function drawSheet(content: SheetContent, clinic: SheetClinic, script: SheetScript): Promise<HTMLCanvasElement> {
  await loadSheetFonts(script)
  const logo = clinic.logo ? await loadImage(clinic.logo) : null
  const canvas = document.createElement('canvas')
  const m = canvas.getContext('2d')!
  const inner = W - PAD * 2
  const ops: Op[] = []
  let y = 0

  // Header band.
  const headH = 200
  ops.push(c => {
    c.fillStyle = '#EFF6FF'; c.fillRect(0, 0, W, headH)
    c.fillStyle = BLUE; c.fillRect(0, headH - 6, W, 6)
    if (logo) {
      const s = Math.min(120 / logo.width, 120 / logo.height)
      const lw = logo.width * s, lh = logo.height * s
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(PAD - 4, 40 - 4, 128, 128, 16); c.fill()
      c.drawImage(logo, PAD + (120 - lw) / 2, 40 + (120 - lh) / 2, lw, lh)
    } else {
      c.fillStyle = BLUE; c.beginPath(); c.arc(PAD + 60, 100, 60, 0, Math.PI * 2); c.fill()
      c.fillStyle = '#fff'; c.font = font(700, 56); c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText(clinic.name.replace(/^Dr\.?\s*/i, '').slice(0, 1).toUpperCase(), PAD + 60, 102)
      c.textAlign = 'left'
    }
  })
  m.font = font(700, 44)
  const nameLines = wrap(m, clinic.name, inner - 150).slice(0, 2)
  ops.push(c => {
    c.textBaseline = 'alphabetic'; c.fillStyle = INK; c.font = font(700, 44)
    const top = clinic.doctor ? (nameLines.length > 1 ? 80 : 98) : (nameLines.length > 1 ? 92 : 115)
    nameLines.forEach((l, i) => c.fillText(l, PAD + 150, top + i * 50))
    if (clinic.doctor) { c.fillStyle = '#334155'; c.font = font(400, 30); c.fillText(clinic.doctor, PAD + 150, top + nameLines.length * 50 + 2) }
  })
  y = headH + 92

  // Title.
  m.font = font(700, 58)
  for (const l of wrap(m, content.title, inner)) { const yy = y; ops.push(c => { c.fillStyle = INK; c.font = font(700, 58); c.fillText(l, PAD, yy) }); y += 72 }

  if (content.intro) {
    y += 6
    m.font = font(400, 34)
    for (const l of wrap(m, content.intro, inner)) { const yy = y; ops.push(c => { c.fillStyle = '#475569'; c.font = font(400, 34); c.fillText(l, PAD, yy) }); y += 50 }
  }

  if (content.paragraphs?.length) {
    y += 20
    m.font = font(400, 31)
    for (const p of content.paragraphs) {
      for (const l of wrap(m, p, inner)) { const yy = y; ops.push(c => { c.fillStyle = INK; c.font = font(400, 31); c.fillText(l, PAD, yy) }); y += 46 }
      y += 14
    }
  }

  if (content.points?.length) {
    y += 34
    m.font = font(400, 34)
    content.points.forEach((p, i) => {
      const lines = wrap(m, p, inner - 72)
      const top = y
      ops.push(c => {
        c.fillStyle = BLUE; c.beginPath(); c.arc(PAD + 24, top - 12, 24, 0, Math.PI * 2); c.fill()
        c.fillStyle = '#fff'; c.font = font(700, 26); c.textAlign = 'center'; c.fillText(String(i + 1), PAD + 24, top - 3); c.textAlign = 'left'
        c.fillStyle = INK; c.font = font(400, 34)
        lines.forEach((l, j) => c.fillText(l, PAD + 72, top + j * 48))
      })
      y += lines.length * 48 + 22
    })
  }

  if (content.callout) {
    y += 24
    m.font = font(700, 30)
    const lines = wrap(m, content.callout, inner - 64)
    const boxTop = y, boxH = lines.length * 44 + 48
    ops.push(c => {
      c.fillStyle = '#FFFBEB'; c.strokeStyle = '#FCD34D'; c.lineWidth = 3
      c.beginPath(); c.roundRect(PAD, boxTop, inner, boxH, 20); c.fill(); c.stroke()
      c.fillStyle = '#78350F'; c.font = font(700, 30)
      lines.forEach((l, j) => c.fillText(l, PAD + 32, boxTop + 58 + j * 44))
    })
    y += boxH
  }

  if (content.signLines?.length) {
    y += 40
    for (const s of content.signLines) {
      const yy = y + 50
      ops.push(c => {
        c.strokeStyle = '#94A3B8'; c.lineWidth = 2; c.beginPath(); c.moveTo(PAD, yy); c.lineTo(PAD + 560, yy); c.stroke()
        c.fillStyle = '#475569'; c.font = font(400, 26); c.fillText(s, PAD, yy + 36)
      })
      y += 110
    }
  }

  // Footer.
  y += 40
  const footTop = y
  m.font = font(400, 26)
  const addr = clinic.address ? wrap(m, clinic.address, inner).slice(0, 2) : []
  ops.push(c => {
    c.fillStyle = '#E2E8F0'; c.fillRect(0, footTop, W, 2)
    let fy = footTop + 62
    if (clinic.phone) { c.fillStyle = BLUE; c.font = font(700, 34); c.fillText(`${content.contactLabel}: ${clinic.phone}`, PAD, fy); fy += 42 }
    c.fillStyle = '#64748B'; c.font = font(400, 26)
    addr.forEach(l => { c.fillText(l, PAD, fy); fy += 34 })
  })
  y = footTop + 62 + (clinic.phone ? 42 : 0) + addr.length * 34 + 30

  canvas.width = W
  canvas.height = Math.ceil(y)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, canvas.height)
  ctx.textBaseline = 'alphabetic'
  for (const op of ops) op(ctx)
  return canvas
}

export function canvasJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no image'))), 'image/jpeg', 0.92))
}

/** Which font family the text needs, from the first Indian-script letter in it. */
export function detectScript(text: string): SheetScript {
  const m = text.match(/[\u0900-\u0D7F]/)
  if (!m) return 'latin'
  const c = m[0].charCodeAt(0)
  if (c <= 0x097F) return 'devanagari'
  if (c <= 0x09FF) return 'bengali'
  if (c <= 0x0A7F) return 'gurmukhi'
  if (c >= 0x0B80 && c <= 0x0BFF) return 'tamil'
  if (c >= 0x0C00 && c <= 0x0C7F) return 'telugu'
  if (c >= 0x0C80 && c <= 0x0CFF) return 'kannada'
  return 'latin' // Gujarati, Odia, Malayalam: the device's own fonts
}

/** Nearest row at or above y (within 400 px) that is plain white, so a page break never cuts a line of text. */
function whiteRowAbove(ctx: CanvasRenderingContext2D, y: number, width: number): number {
  const top = Math.max(0, y - 400)
  const data = ctx.getImageData(0, top, width, y - top).data
  for (let row = y - top - 1; row >= 0; row--) {
    let white = true
    for (let x = 0; x < width; x += 3) {
      const i = (row * width + x) * 4
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) { white = false; break }
    }
    if (white) return top + row
  }
  return y
}

/** A4 PDF: the sheet at full page width, on as many pages as it needs. Uses jsPDF (already a dependency). */
export async function canvasPdf(canvas: HTMLCanvasElement): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const pageW = 190, pageH = 277
  const pxPerMm = canvas.width / pageW
  const pagePx = Math.floor(pageH * pxPerMm)
  const ctx = canvas.getContext('2d')!
  let start = 0, first = true
  while (start < canvas.height) {
    let end = Math.min(canvas.height, start + pagePx)
    if (end < canvas.height) { const cut = whiteRowAbove(ctx, end, canvas.width); if (cut > start + pagePx / 2) end = cut }
    const part = document.createElement('canvas')
    part.width = canvas.width; part.height = end - start
    const pc = part.getContext('2d')!
    pc.fillStyle = '#fff'; pc.fillRect(0, 0, part.width, part.height)
    pc.drawImage(canvas, 0, start, canvas.width, end - start, 0, 0, canvas.width, end - start)
    if (!first) pdf.addPage()
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, pageW, (end - start) / pxPerMm)
    first = false
    start = end
  }
  return pdf.output('blob')
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

/** Opens the phone's share sheet with the file (WhatsApp etc.); false if the browser can't. */
export async function shareFile(blob: Blob, name: string, title: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (!nav.canShare?.({ files: [file] })) return false
  await nav.share({ files: [file], title }).catch(() => {})
  return true
}
