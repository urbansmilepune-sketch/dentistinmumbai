'use client'

// Talks to the DentistIn for Dentists store app (1 Dec 2026). The app loads
// this website and injects window.Capacitor; we call native plugins through
// its low-level nativePromise / addListener, so the website needs no
// Capacitor package. Everything is a no-op in a normal browser.

type Cap = {
  isNativePlatform?: () => boolean
  getPlatform?: () => string
  nativePromise?: (plugin: string, method: string, options?: unknown) => Promise<any>
  addListener?: (plugin: string, event: string, cb: (data: any) => void) => { remove: () => Promise<void> }
}

function cap(): Cap | null {
  if (typeof window === 'undefined') return null
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor
  return c?.isNativePlatform?.() ? c : null
}

export function isNativeApp(): boolean {
  return !!cap()
}

export function appPlatform(): 'android' | 'ios' {
  return cap()?.getPlatform?.() === 'ios' ? 'ios' : 'android'
}

/** The app build includes Firebase (alerts can work). Set by CI in the user agent. */
export function appHasPush(): boolean {
  return isNativeApp() && typeof navigator !== 'undefined' && /DentistInApp\/[^ ]*.*push/.test(navigator.userAgent)
}

/** Window event AppBridge fires after trying to save this phone's alert token. */
export const APP_TOKEN_EVENT = 'din-app-token'

export type AlertPermission = 'granted' | 'denied' | 'prompt' | 'unavailable'

export async function alertPermission(): Promise<AlertPermission> {
  const c = cap()
  if (!c?.nativePromise || !appHasPush()) return 'unavailable'
  try {
    const r = await c.nativePromise('PushNotifications', 'checkPermissions')
    return r?.receive === 'granted' ? 'granted' : r?.receive === 'denied' ? 'denied' : 'prompt'
  } catch { return 'unavailable' }
}

/** Asks for permission (from a tap) and registers. The token arrives via the listener in AppBridge. */
export async function enableAlerts(): Promise<AlertPermission> {
  const c = cap()
  if (!c?.nativePromise || !appHasPush()) return 'unavailable'
  try {
    const r = await c.nativePromise('PushNotifications', 'requestPermissions')
    if (r?.receive !== 'granted') return 'denied'
    await c.nativePromise('PushNotifications', 'register')
    return 'granted'
  } catch { return 'unavailable' }
}

export async function registerIfAllowed(): Promise<void> {
  const c = cap()
  if (!c?.nativePromise) return
  if ((await alertPermission()) !== 'granted') return
  try { await c.nativePromise('PushNotifications', 'register') } catch { /* ignore */ }
}

export function onApp(plugin: string, event: string, cb: (data: any) => void): () => void {
  const c = cap()
  if (!c?.addListener) return () => {}
  const h = c.addListener(plugin, event, cb)
  return () => { h?.remove?.().catch?.(() => {}) }
}

/** Native share sheet in the app. Returns false if not available. */
export async function nativeShare(opts: { title?: string; text?: string; url: string }): Promise<boolean> {
  const c = cap()
  if (!c?.nativePromise) return false
  try {
    const o: Record<string, string> = { dialogTitle: 'Share' }
    if (opts.title) o.title = opts.title
    if (opts.text) o.text = opts.text
    if (opts.url) o.url = opts.url
    await c.nativePromise('Share', 'share', o)
    return true
  } catch (e) {
    // Closing the sheet counts as handled.
    return /cancel/i.test(String((e as Error)?.message || ''))
  }
}
