// Home data: shows the copy saved on the phone at once, then refreshes it.
import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { api, ApiError } from './api'
import { getSession } from './auth'
import type { HomeData } from './types'

const KEY = 'dentistin.home.v1'
let memory: HomeData | null = null
let savedAt: number | null = null
const subs = new Set<(d: HomeData) => void>()
// One request at a time (7 Dec 2026): the tab bar and every screen use this
// hook, and each used to ask for Home at the same moment (2 to 3 calls on
// every app open).
let inflight: Promise<HomeData> | null = null

function fetchHome(): Promise<HomeData> {
  inflight ??= api<HomeData>('/api/app/home')
    .then(fresh => {
      memory = fresh
      savedAt = Date.now()
      subs.forEach(s => s(fresh))
      AsyncStorage.setItem(KEY, JSON.stringify({ at: savedAt, data: fresh })).catch(() => {})
      return fresh
    })
    .finally(() => { inflight = null })
  return inflight
}

/** Something on Home changed (a visit, bill, booking, post): load it again
 * in the background so the Home on screen is right without a pull-down. */
export function homeChanged() { fetchHome().catch(() => {}) }

// Coming back to the app (7 Dec 2026): Android keeps it in memory for hours,
// so Home is loaded again when it returns to the front, if over a minute old.
AppState.addEventListener('change', st => {
  if (st === 'active' && subs.size && getSession() && (savedAt === null || Date.now() - savedAt > 60_000)) homeChanged()
})

/** The last Home data on this phone (or null), without loading. */
export function homeSnapshot(): HomeData | null { return memory }

export function useHome() {
  const [data, setData] = useState<HomeData | null>(memory)
  const [stale, setStale] = useState<number | null>(memory ? savedAt : null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setRefreshing(true)
    setError(null)
    try {
      await fetchHome()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load. Pull down to try again.')
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const sub = (d: HomeData) => { setData(d); setStale(null); setError(null) }
    subs.add(sub)
    let cancelled = false
    ;(async () => {
      if (!memory) {
        try {
          const raw = await AsyncStorage.getItem(KEY)
          if (raw && !cancelled) {
            const saved = JSON.parse(raw) as { at: number; data: HomeData }
            memory = saved.data
            savedAt = saved.at
            setData(saved.data)
            setStale(saved.at)
          }
        } catch {}
      }
      // Another tab loaded it under a minute ago: no need to ask again.
      const fresh = savedAt !== null && Date.now() - savedAt < 60_000 && memory !== null
      if (!cancelled && !fresh) load()
    })()
    return () => { cancelled = true; subs.delete(sub) }
  }, [load])

  return { data, stale, refreshing, error, reload: load }
}

export function clearHomeMemory() { memory = null; savedAt = null }

/** Update one case in the saved feed (after a like or save), everywhere it shows. */
export function patchFeedCase(id: string, p: { liked?: boolean; saved?: boolean; likes?: number; replies?: number }) {
  if (!memory) return
  const next: HomeData = { ...memory, feed: memory.feed.map(it => (it.type === 'case' && it.id === id ? { ...it, ...p } : it)) }
  memory = next
  subs.forEach(s => s(next))
  AsyncStorage.setItem(KEY, JSON.stringify({ at: savedAt ?? Date.now(), data: next })).catch(() => {})
}

type PostItem = Extract<HomeData['feed'][number], { type: 'post' }>
/** Update one post in the saved feed (after a like or poll vote). */
export function patchFeedPost(id: string, p: Partial<Pick<PostItem, 'liked' | 'likes' | 'myVote' | 'pollCounts' | 'replyCount'>>) {
  if (!memory) return
  const next: HomeData = { ...memory, feed: memory.feed.map(it => (it.type === 'post' && it.id === id ? { ...it, ...p } : it)) }
  memory = next
  subs.forEach(s => s(next))
  AsyncStorage.setItem(KEY, JSON.stringify({ at: savedAt ?? Date.now(), data: next })).catch(() => {})
}

/** Update one event's Interested state everywhere it shows. */
export function patchHomeEvent(id: string, interested: boolean) {
  if (!memory?.events) return
  const next: HomeData = { ...memory, events: memory.events.map(e => (e.id === id ? { ...e, interested, interestedCount: Math.max(0, e.interestedCount + (interested === e.interested ? 0 : interested ? 1 : -1)) } : e)) }
  memory = next
  subs.forEach(s => s(next))
}

/** Mark a suggested dentist as followed (or not) in the saved Home copy. */
export function patchFollowing(id: string, following: boolean) {
  if (!memory) return
  const set = new Set(memory.followingIds)
  if (following) set.add(id); else set.delete(id)
  const next: HomeData = { ...memory, followingIds: [...set] }
  memory = next
  subs.forEach(s => s(next))
}
