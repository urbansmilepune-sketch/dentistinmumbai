/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
// Products dentists recommend (recommendations step 2, approved 3 Dec 2026).
//
// A plain list that dentists add to: name, brand, category. There are no
// company accounts and nothing paid here: /products is ordered by how many
// dentists recommend each product (paid connections are not counted).
// Admin > Products merges duplicates and hides junk.
//
// Tables: supabase/migrations/20261203190000_products.sql (run by hand,
// after the step 1 recommendations SQL). Until it runs, /products says
// "opening soon".

import type { SupabaseClient } from '@supabase/supabase-js'
import { adminDb } from '@/lib/national'

export const PRODUCT_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'restorative', label: 'Restorative' },
  { key: 'endodontics', label: 'Endodontics' },
  { key: 'implants', label: 'Implants' },
  { key: 'orthodontics', label: 'Orthodontics and Aligners' },
  { key: 'prosthodontics', label: 'Crowns, Impressions and Lab' },
  { key: 'perio-surgery', label: 'Perio and Surgery' },
  { key: 'equipment', label: 'Equipment and Chairs' },
  { key: 'imaging', label: 'X-Ray and Imaging' },
  { key: 'infection-control', label: 'Sterilisation and Infection Control' },
  { key: 'software', label: 'Software' },
  { key: 'other', label: 'Other' },
]

export function categoryLabel(key: string | null | undefined): string {
  return PRODUCT_CATEGORIES.find(c => c.key === key)?.label || 'Other'
}

export function isCategory(key: unknown): key is string {
  return typeof key === 'string' && PRODUCT_CATEGORIES.some(c => c.key === key)
}

export interface Product { id: string; name: string; brand: string | null; category: string; status: string; mergedInto: string | null; createdAt: string }

function toProduct(r: any): Product {
  return { id: r.id, name: r.name, brand: r.brand || null, category: r.category || 'other', status: r.status, mergedInto: r.merged_into || null, createdAt: r.created_at }
}

export function cleanProductText(raw: unknown, max: number): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** "Tetric N-Ceram" and "tetric n ceram" are the same product. */
export function productKey(name: string, brand: string | null): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
  return `${norm(name)}|${norm(brand || '')}`
}

export async function productsReady(db: SupabaseClient = adminDb()): Promise<boolean> {
  const { error } = await db.from('products').select('id', { head: true, count: 'exact' }).limit(1)
  return !error
}

export async function loadProduct(id: string, db: SupabaseClient = adminDb()): Promise<Product | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await db.from('products').select('*').eq('id', id).maybeSingle()
  if (error || !data) return null
  return toProduct(data)
}

/** Live products, optionally in one category or matching a search. */
export async function listProducts(opts: { category?: string | null; q?: string | null; limit?: number } = {}, db: SupabaseClient = adminDb()): Promise<Product[]> {
  let q = db.from('products').select('*').eq('status', 'live').order('created_at', { ascending: false }).limit(opts.limit ?? 300)
  if (opts.category) q = q.eq('category', opts.category)
  const term = cleanProductText(opts.q, 60).replace(/[%,()]/g, ' ').trim()
  if (term) q = q.or(`name.ilike.%${term}%,brand.ilike.%${term}%`)
  const { data, error } = await q
  if (error) return []
  return (data || []).map(toProduct)
}

/** Live product with the same name and brand, ignoring case, spaces and dashes. */
export async function findDuplicate(name: string, brand: string | null, db: SupabaseClient = adminDb()): Promise<Product | null> {
  const first = name.split(/[\s-]+/)[0]?.replace(/[%,()]/g, '') || name
  const { data } = await db.from('products').select('*').eq('status', 'live').ilike('name', `%${first}%`).limit(50)
  const key = productKey(name, brand)
  const hit = (data || []).find((r: any) => productKey(r.name, r.brand) === key)
  return hit ? toProduct(hit) : null
}

/**
 * Admin: fold a duplicate into the product it repeats. Its recommendations
 * move across (where the same dentist recommended both, the one on the kept
 * product stays) and product answers point at the kept product.
 */
export async function mergeProduct(dupId: string, keepId: string, db: SupabaseClient = adminDb()): Promise<{ ok: boolean; error?: string; moved?: number }> {
  if (dupId === keepId) return { ok: false, error: 'Pick a different product to keep.' }
  const [dup, keep] = await Promise.all([loadProduct(dupId, db), loadProduct(keepId, db)])
  if (!dup || !keep || keep.status !== 'live') return { ok: false, error: 'Product not found.' }
  const { data: recs } = await db.from('recommendations').select('id, dentist_id').eq('item_type', 'product').eq('item_id', dupId)
  const { data: onKeep } = await db.from('recommendations').select('dentist_id').eq('item_type', 'product').eq('item_id', keepId)
  const already = new Set(((onKeep || []) as any[]).map(r => r.dentist_id))
  let moved = 0
  for (const r of (recs || []) as any[]) {
    if (already.has(r.dentist_id)) {
      await db.from('recommendations').delete().eq('id', r.id)
    } else {
      const { error } = await db.from('recommendations').update({ item_id: keepId }).eq('id', r.id)
      if (!error) moved++
    }
  }
  await db.from('network_post_replies').update({ product_id: keepId }).eq('product_id', dupId)
  const { error } = await db.from('products').update({ status: 'merged', merged_into: keepId }).eq('id', dupId)
  if (error) return { ok: false, error: 'Could not merge. Please try again.' }
  return { ok: true, moved }
}
