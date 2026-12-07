'use client'

import { useEffect } from 'react'
import { drawSheet, canvasJpeg, canvasPdf, type SheetClinic, type SheetContent, type SheetScript } from '@/lib/brandedSheet'

interface SheetRequest { id: string; kind: 'jpg' | 'pdf'; content: SheetContent; clinic: SheetClinic; script: SheetScript }
type RNWindow = Window & { ReactNativeWebView?: { postMessage: (m: string) => void }; __drawSheet?: (r: SheetRequest) => void }

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

export default function SheetBridge() {
  useEffect(() => {
    const w = window as RNWindow
    const post = (m: object) => w.ReactNativeWebView?.postMessage(JSON.stringify(m))
    w.__drawSheet = async (req: SheetRequest) => {
      try {
        const canvas = await drawSheet(req.content, req.clinic, req.script)
        const blob = req.kind === 'pdf' ? await canvasPdf(canvas) : await canvasJpeg(canvas)
        post({ id: req.id, ok: true, kind: req.kind, data: await toBase64(blob), width: canvas.width, height: canvas.height })
      } catch (e) {
        post({ id: req.id, ok: false, error: e instanceof Error ? e.message : 'Could not draw the sheet.' })
      }
    }
    post({ ready: true })
    return () => { delete w.__drawSheet }
  }, [])
  return null
}
