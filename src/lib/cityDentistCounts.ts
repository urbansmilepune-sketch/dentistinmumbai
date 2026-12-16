import { unstable_cache } from 'next/cache'
import { createAnonClient } from '@/lib/supabase/anon'

// Active dentists per city slug, for the patient city picker on
// dentistinindia.in (16 Dec 2026). Same rule as the city homepage count
// (dentists.is_active = true). One cached read for all cities instead of
// one per city; 5-minute TTL like the city homepages.
export function getCityDentistCounts(): Promise<Record<string, number>> {
  return unstable_cache(
    async () => {
      const db = createAnonClient()
      const counts: Record<string, number> = {}
      const PAGE = 1000
      for (let from = 0; from < 50000; from += PAGE) {
        const { data, error } = await db.from('dentists').select('city').eq('is_active', true).range(from, from + PAGE - 1)
        if (error) { console.error('[cityDentistCounts]', error.message); break }
        for (const r of (data ?? []) as Array<{ city: string | null }>) {
          if (r.city) counts[r.city] = (counts[r.city] ?? 0) + 1
        }
        if (!data || data.length < PAGE) break
      }
      return counts
    },
    ['city-dentist-counts'],
    { revalidate: 300, tags: ['dentists'] },
  )()
}
