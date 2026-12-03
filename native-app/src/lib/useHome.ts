// Home data: shows the copy saved on the phone at once, then refreshes it.
import { useCallback, useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { api, ApiError } from './api'
import type { HomeData } from './types'

const KEY = 'dentistin.home.v1'
let memory: HomeData | null = null
let savedAt: number | null = null
const subs = new Set<(d: HomeData) => void>()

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
      const fresh = await api<HomeData>('/api/app/home')
      memory = fresh
      savedAt = Date.now()
      subs.forEach(s => s(fresh))
      setStale(null)
      AsyncStorage.setItem(KEY, JSON.stringify({ at: savedAt, data: fresh })).catch(() => {})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load. Pull down to try again.')
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const sub = (d: HomeData) => setData(d)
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
