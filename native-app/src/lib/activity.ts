// Time in the app (week-12 tracking, 6 Dec 2026).
//
// Counts the seconds the app is on screen while a dentist is signed in and
// reports them to /api/app/activity: when the app goes to the background, and
// every 5 minutes while it stays open. The website adds them to the dentist's
// one row for today; nothing per tap is stored. Seconds that could not be
// sent (no internet) are kept on the phone and sent with the next report.
import { AppState, type AppStateStatus } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { send } from './api'

const KEY = 'dentistin.activity.pending'
const EVERY_MS = 5 * 60_000
const MAX_PER_CALL = 900

let since: number | null = null   // when the current on-screen stretch began
let pending = 0                   // seconds counted but not yet sent
let sending = false
let timer: ReturnType<typeof setInterval> | null = null
let sub: { remove(): void } | null = null

function take() {
  if (since === null) return
  const now = Date.now()
  // A stretch longer than the report gap means the phone slept without
  // telling us: count at most one gap.
  pending += Math.min(now - since, EVERY_MS + 60_000) / 1000
  since = now
}

async function flush() {
  take()
  const seconds = Math.floor(Math.min(pending, MAX_PER_CALL))
  if (sending || seconds < 5) return
  sending = true
  try {
    await send('/api/app/activity', { seconds })
    pending = Math.max(0, pending - seconds)
  } catch {
    // Kept for the next report.
  } finally {
    sending = false
    AsyncStorage.setItem(KEY, String(Math.floor(pending))).catch(() => {})
  }
}

function onChange(state: AppStateStatus) {
  if (state === 'active') {
    if (since === null) since = Date.now()
    flush()
  } else {
    take()
    since = null
    flush()
  }
}

/** Start counting (signed in). Safe to call more than once. */
export function startActivity() {
  if (sub) return
  AsyncStorage.getItem(KEY).then(v => { pending += Number(v) || 0 }).catch(() => {})
  since = AppState.currentState === 'active' ? Date.now() : null
  sub = AppState.addEventListener('change', onChange)
  timer = setInterval(() => { if (since !== null) flush() }, EVERY_MS)
}

/** Stop counting (signed out): send what is left, then forget it. */
export function stopActivity() {
  sub?.remove(); sub = null
  if (timer) clearInterval(timer)
  timer = null
  since = null
  pending = 0
  AsyncStorage.removeItem(KEY).catch(() => {})
}

// Which screen was opened (CEO admin › Live & Usage, 9 Dec 2026). One small
// report per screen change while signed in; the website keeps only the first
// path segment ("/case/123" counts as "case"). Failures are ignored.
let lastScreen: string | null = null
export function reportScreen(path: string | null | undefined) {
  if (!sub || !path) return
  const seg = path.replace(/\/\([a-z-]+\)/g, '').split('/').filter(Boolean)[0] || 'home'
  if (seg === lastScreen) return
  lastScreen = seg
  send('/api/app/activity', { screen: '/' + seg }).catch(() => {})
}
