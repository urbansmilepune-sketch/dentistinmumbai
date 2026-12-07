// Branded patient sheets (leaflets) as JPG or PDF in the app (7 Dec 2026).
// The picture is drawn by the website's own drawing code (src/lib/brandedSheet.ts
// on the website) in an invisible WebView at /app-sheet, so Indian scripts
// join correctly, exactly as on the website. The app saves the result to a
// file and opens the phone's share sheet (WhatsApp etc.).
import { useCallback, useRef, useState } from 'react'
import { View } from 'react-native'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { webUrl } from '../lib/config'

export interface SheetContent { title: string; intro?: string; points?: string[]; callout?: string; contactLabel: string }
export interface SheetBrand { name: string; doctor: string | null; phone: string | null; address: string | null; logo: string | null }
export interface SheetJob { kind: 'jpg' | 'pdf'; content: SheetContent; clinic: SheetBrand; script: string }
interface Result { data: string; width: number; height: number }

type Pending = { resolve: (r: Result) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }

export function useSheetMaker() {
  const ref = useRef<WebView>(null)
  const ready = useRef(false)
  const queue = useRef<string[]>([])
  const pending = useRef(new Map<string, Pending>())
  const [failed, setFailed] = useState(false)

  const run = (js: string) => { if (ready.current) ref.current?.injectJavaScript(js); else queue.current.push(js) }

  const make = useCallback((job: SheetJob): Promise<Result> => new Promise((resolve, reject) => {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
    const timer = setTimeout(() => { pending.current.delete(id); reject(new Error('Taking too long. Check the internet and try again.')) }, 30000)
    pending.current.set(id, { resolve, reject, timer })
    run(`window.__drawSheet && window.__drawSheet(${JSON.stringify({ id, ...job })}); true;`)
  }), [])

  function onMessage(e: WebViewMessageEvent) {
    let m: { ready?: boolean; id?: string; ok?: boolean; data?: string; width?: number; height?: number; error?: string }
    try { m = JSON.parse(e.nativeEvent.data) } catch { return }
    if (m.ready) {
      ready.current = true; setFailed(false)
      const q = queue.current; queue.current = []
      q.forEach(js => ref.current?.injectJavaScript(js))
      return
    }
    const p = m.id ? pending.current.get(m.id) : undefined
    if (!p) return
    clearTimeout(p.timer); pending.current.delete(m.id!)
    if (m.ok && m.data) p.resolve({ data: m.data, width: m.width || 1080, height: m.height || 1400 })
    else p.reject(new Error(m.error || 'Could not make the sheet.'))
  }

  const host = (
    <View style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }} pointerEvents="none">
      <WebView
        ref={ref}
        source={{ uri: webUrl('/app-sheet') }}
        onMessage={onMessage}
        onError={() => setFailed(true)}
        onHttpError={() => setFailed(true)}
        javaScriptEnabled
        originWhitelist={['https://*']}
      />
    </View>
  )
  return { host, make, failed }
}

/** Saves the sheet to a file and opens the share sheet. */
export async function shareSheet(r: Result, kind: 'jpg' | 'pdf', name: string, title: string) {
  const file = new File(Paths.cache, `${name}.${kind}`)
  if (file.exists) file.delete()
  file.create()
  file.write(r.data, { encoding: 'base64' })
  await Sharing.shareAsync(file.uri, {
    mimeType: kind === 'pdf' ? 'application/pdf' : 'image/jpeg',
    UTI: kind === 'pdf' ? 'com.adobe.pdf' : 'public.jpeg',
    dialogTitle: title,
  })
}
