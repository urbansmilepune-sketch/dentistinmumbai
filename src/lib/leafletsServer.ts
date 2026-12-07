// Server side of patient leaflets (6 Dec 2026). See src/lib/leaflets.ts.
import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb, cityNameOf, isMissingColumnError } from '@/lib/national'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface LeafletClinic { id: string; name: string; doctor: string | null; phone: string | null; address: string | null; logo: string | null }
export type SavedLeaflet = { title: string | null; intro: string | null; points: string[]; call: string | null }

export async function loadLeafletClinic(dentistId: string, db: SupabaseClient = adminDb()): Promise<LeafletClinic | null> {
  const { data } = await db.from('dentists').select('id, name, clinic_name, phone, whatsapp, address, city, clinic_logo_url').eq('id', dentistId).maybeSingle()
  if (!data) return null
  const d = data as any
  const doctor = d.name ? (/^dr\.?\s/i.test(d.name) ? d.name : `Dr. ${d.name}`) : null
  const cityName = cityNameOf(d.city)
  return {
    id: d.id, name: d.clinic_name || doctor || 'Your Clinic', doctor: d.clinic_name ? doctor : null,
    phone: d.phone || d.whatsapp || null,
    address: d.address || cityName,
    logo: typeof d.clinic_logo_url === 'string' && /^https:\/\//.test(d.clinic_logo_url) ? d.clinic_logo_url : null,
  }
}

export async function loadSavedLeaflets(dentistId: string, db: SupabaseClient = adminDb()): Promise<{ saved: Record<string, SavedLeaflet>; enabled: boolean }> {
  const { data, error } = await db.from('clinic_leaflets').select('leaflet_key, title, intro, points, call_text').eq('dentist_id', dentistId).limit(100)
  if (error) return { saved: {}, enabled: !isMissingColumnError(error) }
  const saved: Record<string, SavedLeaflet> = {}
  for (const r of (data || []) as any[]) {
    saved[r.leaflet_key] = { title: r.title, intro: r.intro, points: Array.isArray(r.points) ? r.points.map(String) : [], call: r.call_text }
  }
  return { saved, enabled: true }
}

/** The clinic logo as a data URI for the browser-drawn sheet (no cross-origin canvas problems), or null. */
export async function logoDataUri(url: string | null): Promise<string | null> {
  if (!url) return null
  let u = url
  if (u.includes('res.cloudinary.com/') && u.includes('/image/upload/')) u = u.replace('/image/upload/', '/image/upload/f_png,w_240,h_240,c_limit/')
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(2500) })
    if (!res.ok) return null
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 2_000_000) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch { return null }
}
