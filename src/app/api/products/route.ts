/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// GET  /api/products?q=&category= — search the product list (signed-in
//      dentists; used by "Add a product" and product answers).
// POST /api/products — add a product { name, brand, category }. Returns the
//      existing one when it is already listed, so dentists recommend the
//      same product instead of making a copy.
//
// Rules: src/lib/products.ts.

import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { canRecommend } from '@/lib/recommendations'
import { cleanProductText, findDuplicate, isCategory, listProducts, productsReady } from '@/lib/products'

const DAILY_LIMIT = 15

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const sp = request.nextUrl.searchParams
  const category = isCategory(sp.get('category')) ? sp.get('category') : null
  const items = await listProducts({ q: sp.get('q'), category, limit: 8 })
  return NextResponse.json({ items: items.map(p => ({ id: p.id, name: p.name, brand: p.brand, category: p.category })) })
}

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const body = await request.json().catch(() => null) as any
  const name = cleanProductText(body?.name, 80)
  const brand = cleanProductText(body?.brand, 60) || null
  const category = isCategory(body?.category) ? body.category : null
  if (name.length < 2) return NextResponse.json({ error: 'Write the product name.' }, { status: 400 })
  if (!category) return NextResponse.json({ error: 'Pick a category.' }, { status: 400 })

  const db = adminDb()
  if (!(await productsReady(db))) return NextResponse.json({ error: 'Products open soon.' }, { status: 503 })
  if (!(await canRecommend(viewer.id, db))) {
    return NextResponse.json({ error: 'Only dentists whose registration we have checked can add products. Add your number on the Verify page.', verify: true }, { status: 403 })
  }

  const dup = await findDuplicate(name, brand, db)
  if (dup) return NextResponse.json({ success: true, id: dup.id, existing: true })

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { count } = await db.from('products').select('id', { count: 'exact', head: true }).eq('added_by', viewer.id).gte('created_at', since)
  if ((count ?? 0) >= DAILY_LIMIT) return NextResponse.json({ error: 'You have added a lot of products today. Please try again tomorrow.' }, { status: 429 })

  const { data, error } = await db.from('products').insert({ name, brand, category, added_by: viewer.id }).select('id').single()
  if (error || !data) {
    // Someone added the same one a moment ago (unique index).
    const again = await findDuplicate(name, brand, db)
    if (again) return NextResponse.json({ success: true, id: again.id, existing: true })
    return NextResponse.json({ error: 'Could not add. Please try again.' }, { status: 500 })
  }
  return NextResponse.json({ success: true, id: data.id, existing: false })
}
