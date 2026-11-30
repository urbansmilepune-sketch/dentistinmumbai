// Meta (Facebook) Pixel — DENTIST REGISTRATION PAGES ONLY.
//
// Used to measure dentist sign-ups from Meta ads/posts (Zero Commission
// December campaign). It must never load on patient pages: <MetaPixel /> is
// mounted only on /for-dentists, /for-dentists/register and /join.
//
// The ID comes from NEXT_PUBLIC_META_PIXEL_ID (set in Vercel). With it unset,
// everything here is a no-op, so nothing loads until the ID is added.
//
// Two settings keep the pixel from tracking more than we ask it to:
// - disablePushState: Meta auto-fires a PageView on every client-side route
//   change. After signup the dentist lands in the dashboard via a soft
//   navigation; without this, dashboard and any later page would be tracked.
// - autoConfig off: stops Meta reading button clicks and page metadata on its
//   own. We send only PageView (on the pages above) and CompleteRegistration.

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue: unknown[]
  push: Fbq
  loaded: boolean
  version: string
  disablePushState?: boolean
}

declare global {
  interface Window {
    fbq?: Fbq
    _fbq?: Fbq
  }
}

export const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim()

let initialised = false

// Meta's standard base code, written out as a function so it runs once on
// demand instead of as an inline <script> on every page.
function installBaseCode() {
  if (window.fbq) return
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args)
    else n.queue.push(args)
  } as Fbq
  n.push = n
  n.loaded = true
  n.version = '2.0'
  n.queue = []
  window.fbq = n
  if (!window._fbq) window._fbq = n
  const s = document.createElement('script')
  s.async = true
  s.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(s)
}

function ensurePixel(): Fbq | null {
  if (typeof window === 'undefined' || !META_PIXEL_ID) return null
  if (!initialised) {
    installBaseCode()
    const fbq = window.fbq!
    fbq.disablePushState = true
    fbq('set', 'autoConfig', false, META_PIXEL_ID)
    fbq('init', META_PIXEL_ID)
    initialised = true
  }
  return window.fbq ?? null
}

export function trackPixelPageView() {
  ensurePixel()?.('track', 'PageView')
}

// Fire on a successful dentist signup. `source` says which form it came from
// so the Meta Events Manager can split city sign-ups from national ones.
export function trackCompleteRegistration(source: 'city_register' | 'city_modal' | 'national_join', city?: string) {
  ensurePixel()?.('track', 'CompleteRegistration', {
    content_name: source,
    ...(city ? { content_category: city } : {}),
    status: true,
  })
}

// The modal hard-navigates to the dashboard right after signup, which can
// cancel the pixel request. Give it a moment first (only when the pixel is on).
export function pixelFlushDelay(): Promise<void> {
  if (!META_PIXEL_ID) return Promise.resolve()
  return new Promise(resolve => setTimeout(resolve, 400))
}
