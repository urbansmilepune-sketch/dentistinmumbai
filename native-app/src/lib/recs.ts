// Product recommendations (Phase 4, Dec 2026): the shapes /api/app/products
// sends, shared by the Products, Product and Recommend a Product screens.
export interface Recommender { id: string; name: string; slug: string; photo: string | null; city: string | null }
export interface Rec { id: string; reason: string; usedHow: string; connection: string; detail: string; at: string; by: Recommender }
export interface Gate { ok: boolean; title?: string; body?: string; cta?: string; path?: string }
export interface RecForm { usedHow: Array<{ key: string; label: string }>; connections: Array<{ key: string; label: string }> }
export interface ProductSummary {
  id: string; name: string; brand: string | null; category: string; categoryLabel: string
  count: number; followed: number; faces: Recommender[]; top: Rec | null; mine: Rec | null
}
export interface ProductList { ready: boolean; categories: Array<{ key: string; label: string }>; items: ProductSummary[]; gate: Gate; form: RecForm }
export interface ProductDetail extends ProductSummary { recs: Rec[]; gate: Gate; form: RecForm }

/** "Recommended by 4 dentists · 2 you follow" */
export function recLine(s: { count: number; followed: number }): string {
  if (!s.count) return 'No recommendations yet'
  const n = `Recommended by ${s.count} dentist${s.count === 1 ? '' : 's'}`
  return s.followed ? `${n} · ${s.followed} you follow` : n
}
