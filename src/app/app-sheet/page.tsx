import type { Metadata } from 'next'
import SheetBridge from './SheetBridge'

// Hidden helper page for the React Native app (7 Dec 2026). The app loads it
// in an invisible WebView and asks it to draw a branded patient sheet (leaflet
// or consent form) with src/lib/brandedSheet.ts, so Indian scripts come out
// exactly as on the website. Nothing here is shown to anyone; it holds no data
// of its own, it only draws what the app sends.
export const metadata: Metadata = { title: 'Sheet', robots: { index: false, follow: false } }

export default function AppSheetPage() {
  return <SheetBridge />
}
