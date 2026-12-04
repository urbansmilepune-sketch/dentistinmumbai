// GET /api/app/products?c=&q=  (React Native app, Phase 4, Dec 2026)
// Products Dentists Recommend, ranked the same way as dentistinindia.in/products:
// most recommendations first (paid connections not counted), then ones from
// people you follow. Adding a product and recommending use the website's own
// /api/products and /api/recommendations routes.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { PRODUCT_CATEGORIES, categoryLabel, isCategory, listProducts, productsReady } from '@/lib/products'
import { followingSet, groupByItem, loadRecsFor, recommendGate, summarise } from '@/lib/recommendations'
import { PRODUCT_FORM, gateJson, summaryJson } from '@/lib/appRecs'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const sp = request.nextUrl.searchParams
  const category = isCategory(sp.get('c')) ? sp.get('c') : null
  const q = String(sp.get('q') || '').slice(0, 60)
  const categories = PRODUCT_CATEGORIES.map(c => ({ key: c.key, label: c.label }))
  if (!(await productsReady())) return NextResponse.json({ ready: false, categories, items: [], gate: { ok: false }, form: PRODUCT_FORM })

  const [products, follows, gate] = await Promise.all([listProducts({ category, q }), followingSet(viewer.id), recommendGate(viewer.id)])
  const recs = groupByItem(await loadRecsFor('product', products.map(p => p.id)))
  const items = products
    .map(p => ({ p, s: summarise(recs.get(p.id) || [], viewer.id, follows) }))
    .sort((a, b) => b.s.count - a.s.count || b.s.followed - a.s.followed || a.p.name.localeCompare(b.p.name))
    .slice(0, 100)
    .map(({ p, s }) => ({ id: p.id, name: p.name, brand: p.brand, category: p.category, categoryLabel: categoryLabel(p.category), ...summaryJson(s) }))
  return NextResponse.json({ ready: true, categories, items, gate: gateJson(gate), form: PRODUCT_FORM }, { headers: { 'Cache-Control': 'no-store' } })
}
