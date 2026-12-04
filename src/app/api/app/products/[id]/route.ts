// GET /api/app/products/[id]  (React Native app, Phase 4, Dec 2026)
// One product: who recommends it, in their words, with each connection shown.
// Same as dentistinindia.in/products/[id]. A merged product points to the one
// it was folded into.
import { NextRequest, NextResponse } from 'next/server'
import { getViewerDentist } from '@/lib/national'
import { categoryLabel, loadProduct } from '@/lib/products'
import { followingSet, loadRecsFor, recommendGate, summarise } from '@/lib/recommendations'
import { PRODUCT_FORM, gateJson, recJson, summaryJson } from '@/lib/appRecs'

export const dynamic = 'force-dynamic'

export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const { id } = await ctx.params
  let product = await loadProduct(id)
  if (product?.status === 'merged' && product.mergedInto) product = await loadProduct(product.mergedInto)
  if (!product || product.status !== 'live') return NextResponse.json({ error: 'This product is not listed any more.' }, { status: 404 })
  const [recs, follows, gate] = await Promise.all([loadRecsFor('product', [product.id]), followingSet(viewer.id), recommendGate(viewer.id)])
  const s = summarise(recs, viewer.id, follows)
  return NextResponse.json({
    id: product.id, name: product.name, brand: product.brand, category: product.category, categoryLabel: categoryLabel(product.category),
    ...summaryJson(s),
    recs: recs.map(recJson),
    gate: gateJson(gate), form: PRODUCT_FORM,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
