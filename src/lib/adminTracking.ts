// Two small logs for the admin Command centre (1 Dec 2026). Both run after
// the response is sent (next/server `after`), are best-effort, and do
// nothing until the SQL file admin-command-centre/1-run-in-supabase.sql has
// created the search_misses table (analytics_events already exists).
//
//  - logSearchMiss: a patient searched on a city site and got nothing back
//    (no area, treatment or dentist). Shows demand we can't serve yet.
//  - logIndiaVisit: a signed-in dentist opened any dentistinindia.in page.
//    One 'india_visit' row per dentist per IST day in analytics_events, so
//    "active dentists" and retention count people who only read the feed.

import { after } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
}

function schedule(fn: () => Promise<void>) {
  try {
    after(async () => { try { await fn() } catch { /* best-effort */ } })
  } catch {
    // Called outside a request (build time): skip.
  }
}

export function logSearchMiss(q: string, city: string) {
  const text = q.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 120)
  if (text.length < 2) return
  schedule(async () => {
    const c = db()
    if (!c) return
    await c.from('search_misses').insert({ q: text, city })
  })
}

const IST_OFFSET_MS = 330 * 60 * 1000
const seen = new Map<string, string>() // dentistId -> IST day, per server instance

export function logIndiaVisit(dentistId: string) {
  const istDay = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10)
  if (seen.get(dentistId) === istDay) return
  seen.set(dentistId, istDay)
  if (seen.size > 5000) seen.clear()
  schedule(async () => {
    const c = db()
    if (!c) return
    // Start of the IST day, in UTC.
    const dayStart = new Date(Date.parse(istDay + 'T00:00:00Z') - IST_OFFSET_MS).toISOString()
    const { data } = await c.from('analytics_events').select('id')
      .eq('dentist_id', dentistId).eq('event_type', 'india_visit').gte('created_at', dayStart).limit(1)
    if (data && data.length) return
    await c.from('analytics_events').insert({ dentist_id: dentistId, event_type: 'india_visit' })
  })
}
