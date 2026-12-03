'use client'

// Clinic stamp editor: step 1 crop (round / square / rectangle, zoom, rotate),
// step 2 clean-up + preview on a sample prescription. Everything runs on a
// canvas in the browser; the result is a transparent PNG that the parent
// uploads to /api/dentist/upload-stamp.

import { useCallback, useMemo, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'

type Shape = 'round' | 'square' | 'rect'
const ASPECT: Record<Shape, number> = { round: 1, square: 1, rect: 3 / 2 }
const OUT_W = 600

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
}

// Crop with rotation (react-easy-crop's croppedAreaPixels refer to the image
// after rotating it inside its bounding box), scale to OUT_W wide, mask to a
// circle for round stamps. Returns the raw cropped canvas.
async function cropToCanvas(src: string, area: Area, rotation: number, shape: Shape): Promise<HTMLCanvasElement> {
  const img = await loadImage(src)
  const rad = (rotation * Math.PI) / 180
  const sin = Math.abs(Math.sin(rad)), cos = Math.abs(Math.cos(rad))
  const bW = img.width * cos + img.height * sin
  const bH = img.width * sin + img.height * cos

  const rotated = document.createElement('canvas')
  rotated.width = Math.round(bW)
  rotated.height = Math.round(bH)
  const rctx = rotated.getContext('2d')!
  rctx.fillStyle = '#fff'
  rctx.fillRect(0, 0, rotated.width, rotated.height)
  rctx.translate(bW / 2, bH / 2)
  rctx.rotate(rad)
  rctx.drawImage(img, -img.width / 2, -img.height / 2)

  const outH = Math.round(OUT_W / ASPECT[shape])
  const out = document.createElement('canvas')
  out.width = OUT_W
  out.height = outH
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, OUT_W, outH)
  ctx.drawImage(rotated, area.x, area.y, area.width, area.height, 0, 0, OUT_W, outH)
  if (shape === 'round') {
    // Keep only the circle; the corners become transparent.
    ctx.globalCompositeOperation = 'destination-in'
    ctx.beginPath()
    ctx.arc(OUT_W / 2, outH / 2, Math.min(OUT_W, outH) / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
  }
  return out
}

// Turns paper into transparency and optionally deepens the ink. The paper
// level is measured from the photo itself (90th percentile brightness), so a
// slightly grey photo taken indoors still clears.
function cleanUp(cropped: HTMLCanvasElement, removeWhite: boolean, darken: boolean): string {
  const c = document.createElement('canvas')
  c.width = cropped.width
  c.height = cropped.height
  const ctx = c.getContext('2d')!
  ctx.drawImage(cropped, 0, 0)
  const data = ctx.getImageData(0, 0, c.width, c.height)
  const px = data.data

  let paper = 255
  if (removeWhite) {
    const hist = new Array(256).fill(0)
    let n = 0
    for (let i = 0; i < px.length; i += 16) {
      if (px[i + 3] === 0) continue
      hist[Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2])]++
      n++
    }
    let acc = 0
    for (let l = 0; l < 256; l++) { acc += hist[l]; if (acc >= n * 0.9) { paper = l; break } }
  }
  const hi = paper - 18
  const lo = Math.max(0, paper - 90)

  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    let a = 1
    if (removeWhite) a = lum >= hi ? 0 : lum <= lo ? 1 : (hi - lum) / (hi - lo)
    if (darken) {
      px[i] = px[i] * 0.6; px[i + 1] = px[i + 1] * 0.6; px[i + 2] = px[i + 2] * 0.6
      a = Math.min(1, a * 1.3)
    }
    px[i + 3] = Math.round(px[i + 3] * a)
  }
  ctx.putImageData(data, 0, 0)
  return c.toDataURL('image/png')
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(',')
  const mime = head.match(/data:(.*?);/)?.[1] || 'image/png'
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

interface Props {
  imageSrc: string
  saving?: boolean
  clinicName: string
  doctorName: string
  regNo: string
  signatureUrl: string | null
  onCancel: () => void
  onSave: (blob: Blob) => void
}

const btnBase: React.CSSProperties = { minHeight: 44, borderRadius: 10, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14, cursor: 'pointer' }
const primary: React.CSSProperties = { ...btnBase, padding: '11px 22px', background: 'var(--blue)', color: '#fff', border: 'none' }
const secondary: React.CSSProperties = { ...btnBase, padding: '11px 18px', background: '#fff', color: 'var(--text)', border: '1.5px solid var(--border)' }

export default function StampEditorModal({ imageSrc, saving, clinicName, doctorName, regNo, signatureUrl, onCancel, onSave }: Props) {
  const [step, setStep] = useState<'crop' | 'preview'>('crop')
  const [shape, setShape] = useState<Shape>('round')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [area, setArea] = useState<Area | null>(null)
  const [cropped, setCropped] = useState<HTMLCanvasElement | null>(null)
  const [removeWhite, setRemoveWhite] = useState(true)
  const [darken, setDarken] = useState(false)
  const [err, setErr] = useState('')

  const onCropComplete = useCallback((_a: Area, px: Area) => setArea(px), [])

  // Pure canvas work, recomputed when a toggle changes (600px wide: fast).
  const result = useMemo(() => {
    if (!cropped) return null
    try { return cleanUp(cropped, removeWhite, darken) } catch { return null }
  }, [cropped, removeWhite, darken])

  async function goPreview() {
    if (!area) return
    setErr('')
    try {
      setCropped(await cropToCanvas(imageSrc, area, rotation, shape))
      setStep('preview')
    } catch {
      setErr('Could not read this image. Try another photo.')
    }
  }

  const busy = !!saving

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={busy ? undefined : onCancel} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} />
      <div style={{ position: 'relative', width: '100%', maxWidth: 440, maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', background: '#fff', borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17 }}>{step === 'crop' ? 'Adjust Stamp' : 'Preview'}</h3>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
            {step === 'crop' ? 'Drag to move, pinch or use the slider to zoom. Fit the stamp inside the frame.' : 'This is how the stamp will look on your prescriptions and invoices.'}
          </p>
        </div>

        {step === 'crop' ? (
          <>
            <div style={{ position: 'relative', width: '100%', aspectRatio: '1 / 1', background: '#1a1a1a' }}>
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={ASPECT[shape]}
                cropShape={shape === 'round' ? 'round' : 'rect'}
                showGrid={false}
                minZoom={0.5}
                restrictPosition={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onRotationChange={setRotation}
                onCropComplete={onCropComplete}
              />
            </div>
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', background: '#EEF1F5', borderRadius: 10, padding: 3, gap: 3 }}>
                {([['round', 'Round'], ['square', 'Square'], ['rect', 'Rectangle']] as [Shape, string][]).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setShape(k)}
                    style={{ flex: 1, minHeight: 38, border: 'none', borderRadius: 8, fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 13, cursor: 'pointer', background: shape === k ? '#fff' : 'transparent', color: shape === k ? 'var(--text)' : 'var(--muted)', boxShadow: shape === k ? '0 1px 2px rgba(0,0,0,0.12)' : 'none' }}
                  >{label}</button>
                ))}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, fontWeight: 600 }}>
                Zoom
                <input type="range" min={0.5} max={3} step={0.01} value={zoom} onChange={e => setZoom(Number(e.target.value))} aria-label="Zoom" style={{ flex: 1, accentColor: 'var(--blue)' }} />
              </label>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
                Rotate
                <span style={{ display: 'flex', gap: 8 }}>
                  <button type="button" aria-label="Rotate left" onClick={() => setRotation(r => (r + 270) % 360)} style={{ ...secondary, padding: '6px 14px', minHeight: 38 }}>↺</button>
                  <button type="button" aria-label="Rotate right" onClick={() => setRotation(r => (r + 90) % 360)} style={{ ...secondary, padding: '6px 14px', minHeight: 38 }}>↻</button>
                </span>
              </div>
              {err && <div style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" onClick={onCancel} style={secondary}>Cancel</button>
                <button type="button" onClick={goPreview} disabled={!area} style={{ ...primary, opacity: area ? 1 : 0.6 }}>Next</button>
              </div>
            </div>
          </>
        ) : (
          <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Sample prescription footer, drawn with the dentist's own details */}
            <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 14, fontSize: 11, color: '#1a1a1a', lineHeight: 1.4, background: '#fff' }}>
              <div style={{ borderBottom: '2px solid #0F172A', paddingBottom: 6, marginBottom: 8, fontWeight: 700, fontSize: 13 }}>{clinicName || 'Your Clinic'}</div>
              <div style={{ color: '#64748b' }}>Rx · Sample Patient</div>
              <div style={{ borderBottom: '1px solid #eef1f5', padding: '4px 0' }}><b>Amoxicillin 500mg</b> · 1-0-1 · 5 days</div>
              <div style={{ borderBottom: '1px solid #eef1f5', padding: '4px 0' }}><b>Ketorolac 10mg</b> · SOS · 3 days</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14, gap: 12 }}>
                <div style={{ width: 120, height: 90, display: 'flex', alignItems: 'flex-end' }}>
                  {result && <img src={result} alt="Your stamp" style={{ maxWidth: 120, maxHeight: 90, objectFit: 'contain' }} />}
                </div>
                <div style={{ textAlign: 'center', fontSize: 10 }}>
                  {signatureUrl
                    ? <img src={signatureUrl} alt="" style={{ maxWidth: 110, maxHeight: 34, objectFit: 'contain', display: 'block', margin: '0 auto 2px' }} />
                    : <div style={{ height: 30 }} />}
                  <div style={{ borderTop: '1px solid #1a1a1a', width: 110, margin: '0 auto 3px' }} />
                  <b>{doctorName || 'Doctor'}</b>
                  {regNo && <div>Reg. No: {regNo}</div>}
                </div>
              </div>
            </div>

            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, gap: 12 }}>
              Remove White Background
              <input type="checkbox" checked={removeWhite} onChange={e => setRemoveWhite(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--blue)' }} />
            </label>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, gap: 12 }}>
              Make Ink Darker
              <input type="checkbox" checked={darken} onChange={e => setDarken(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--blue)' }} />
            </label>
            {err && <div style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setStep('crop')} disabled={busy} style={secondary}>Back</button>
              <button type="button" onClick={() => result && onSave(dataUrlToBlob(result))} disabled={busy || !result}
                style={{ ...primary, opacity: busy || !result ? 0.6 : 1, cursor: busy ? 'not-allowed' : 'pointer' }}
              >{busy ? 'Saving…' : 'Save Stamp'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
