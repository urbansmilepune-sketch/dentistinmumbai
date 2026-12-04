// Shapes the app's product screens send (Phase 4, Dec 2026). Same data as
// the website's /products pages, flattened to JSON.
import { blockReason, type RecommendGate } from '@/components/national/recommend/blockReason'
import type { ItemSummary, Rec } from '@/lib/recommendations'
import { CONNECTIONS, USED_HOW, detailLine } from '@/lib/recommendations'

export function recJson(r: Rec) {
  return { id: r.id, reason: r.reason, usedHow: r.usedHow, connection: r.connection, detail: detailLine({ used_how: r.usedHow, connection: r.connection }), at: r.createdAt, by: r.by }
}

export function summaryJson(s: ItemSummary) {
  return { count: s.count, followed: s.followed, faces: s.faces, top: s.top ? recJson(s.top) : null, mine: s.mine ? recJson(s.mine) : null }
}

/** Can they recommend, and if not, what to show instead of the form. */
export function gateJson(g: RecommendGate) {
  const b = blockReason(g)
  return b ? { ok: false, title: b.title, body: b.body, cta: b.cta, path: b.href } : { ok: true }
}

export const PRODUCT_FORM = {
  usedHow: USED_HOW.product,
  connections: CONNECTIONS.map(c => ({ key: c.key, label: c.label })),
}
