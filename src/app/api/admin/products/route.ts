/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// Admin > Products (recommendations step 2, 3 Dec 2026).
//   GET  — every live and hidden product, newest first, with how many
//          dentists recommend it and who added it.
//   POST — { id, action: 'hide' | 'show' | 'merge' | 'edit', keepId?, name?, brand?, category? }
//          merge folds a duplicate into keepId (src/lib/products.ts).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { cleanProductText, isCategory, mergeProduct } from '@/lib/products'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await db.from('products').select('id, name, brand, category, status, created_at, added_by, dentists!added_by(name, slug)')
    .in('status', ['live', 'hidden']).order('created_at', { ascending: false }).limit(1000)
  if (error) return NextResponse.json({ error: error.message, sql_run: false }, { status: 200 })
  const ids = (data || []).map((p: any) => p.id)
  const counts = new Map<string, number>()
  if (ids.length) {
    const { data: recs } = await db.from('recommendations').select('item_id').eq('item_type', 'product').eq('status', 'live').in('item_id', ids)
    for (const r of (recs || []) as any[]) counts.set(r.item_id, (counts.get(r.item_id) || 0) + 1)
  }
  return NextResponse.json({
    sql_run: true,
    products: (data || []).map((p: any) => ({
      id: p.id, name: p.name, brand: p.brand, category: p.category, status: p.status, created_at: p.created_at,
      added_by: p.dentists ? { name: p.dentists.name, slug: p.dentists.slug } : null,
      recs: counts.get(p.id) || 0,
    })),
  })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const json = await request.json().catch(() => null) as any
  const id = String(json?.id || '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 })
  const action = json?.action
  if (action === 'hide' || action === 'show') {
    const { error } = await db.from('products').update({ status: action === 'hide' ? 'hidden' : 'live' }).eq('id', id)
    if (error) return NextResponse.json({ error: action === 'show' ? 'A live product with this name already exists. Merge instead.' : error.message }, { status: 400 })
    return NextResponse.json({ success: true })
  }
  if (action === 'merge') {
    const keepId = String(json?.keepId || '')
    if (!/^[0-9a-f-]{36}$/i.test(keepId)) return NextResponse.json({ error: 'Pick the product to keep.' }, { status: 400 })
    const r = await mergeProduct(id, keepId, db)
    return NextResponse.json(r.ok ? { success: true, moved: r.moved } : { error: r.error }, { status: r.ok ? 200 : 400 })
  }
  if (action === 'edit') {
    const name = cleanProductText(json?.name, 80)
    const brand = cleanProductText(json?.brand, 60) || null
    if (name.length < 2 || !isCategory(json?.category)) return NextResponse.json({ error: 'Name and category are needed.' }, { status: 400 })
    const { error } = await db.from('products').update({ name, brand, category: json.category }).eq('id', id)
    if (error) return NextResponse.json({ error: 'A product with this name already exists. Merge instead.' }, { status: 400 })
    return NextResponse.json({ success: true })
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
