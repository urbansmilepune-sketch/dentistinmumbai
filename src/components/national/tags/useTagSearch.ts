'use client'

// Colleagues the signed-in dentist can tag, matching what they typed
// (Tag Colleagues, 9 Dec 2026). Debounced; keeps the last answer.
import { useEffect, useState } from 'react'

export interface TagCandidate { id: string; name: string; slug: string; photo: string | null; line: string; follow: boolean }
export interface TaggedPerson { id: string; name: string; slug?: string }

export function useTagSearch(query: string | null): { people: TagCandidate[]; loading: boolean } {
  const [people, setPeople] = useState<TagCandidate[]>([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (query === null) return
    let stop = false
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/tags/search?q=${encodeURIComponent(query)}`)
        const data = await res.json().catch(() => ({}))
        if (!stop) setPeople(Array.isArray(data?.people) ? data.people : [])
      } catch {
        if (!stop) setPeople([])
      } finally {
        if (!stop) setLoading(false)
      }
    }, 200)
    return () => { stop = true; clearTimeout(t) }
  }, [query])
  return { people, loading }
}

/** Ids of tagged people whose "@Name" is still in the text. */
export function liveTagIds(text: string, people: TaggedPerson[]): string[] {
  return people.filter(p => text.includes(`@${p.name}`)).map(p => p.id)
}
