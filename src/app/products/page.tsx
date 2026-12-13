import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import ItemTile from '@/components/national/recommend/ItemTile'
import { RecSummaryLine } from '@/components/national/recommend/RecViews'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { PRODUCT_CATEGORIES, categoryLabel, isCategory, listProducts, productsReady } from '@/lib/products'
import { followingSet, groupByItem, loadRecsFor, summarise } from '@/lib/recommendations'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Products Dentists Recommend | DentistIn India' },
  robots: { index: false, follow: false },
}

// /products — materials, equipment and software that verified dentists
// recommend to each other (recommendations step 2, 3 Dec 2026). Dentists
// only. Ordered by how many dentists recommend each product; nothing here
// is paid, and no company can change the order.

type SP = { c?: string; q?: string }

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/products" title="Product recommendations are for dentists" />
  const sp = await searchParams
  const category = isCategory(sp.c) ? sp.c : null
  const q = String(sp.q || '').slice(0, 60)

  if (!(await productsReady())) {
    return (
      <NationalShell>
        <main style={{ ...ui.page, maxWidth: 720 }}>
          <h1 style={ui.h1}>Products Dentists Recommend</h1>
          <div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>Opening soon.</p></div>
        </main>
      </NationalShell>
    )
  }

  const products = await listProducts({ category, q })
  const recs = groupByItem(await loadRecsFor('product', products.map(p => p.id)))
  const follows = await followingSet(viewer.id)
  const rows = products
    .map(p => ({ p, s: summarise(recs.get(p.id) || [], viewer.id, follows) }))
    .sort((a, b) => b.s.count - a.s.count || b.s.followed - a.s.followed || a.p.name.localeCompare(b.p.name))

  const link = (patch: Partial<SP>) => {
    const next = { c: category || undefined, q: q || undefined, ...patch }
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v)
    const s = p.toString()
    return `/products${s ? '?' + s : ''}`
  }

  return (
    <NationalShell>
      <main style={{ ...ui.page, maxWidth: 820 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={ui.h1}>Products Dentists Recommend</h1>
            <p style={ui.sub}>Materials, equipment and software, recommended by verified dentists who use them. Nothing here is paid for.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href={`/products/ask${category ? `?c=${category}` : ''}`} style={ui.btnGhost}>Ask Colleagues</Link>
            <Link href="/products/new" style={ui.btn}>+ Recommend a Product</Link>
          </div>
        </div>

        <form action="/products" style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          {category && <input type="hidden" name="c" value={category} />}
          <label htmlFor="pq" style={{ position: 'absolute', left: -9999 }}>Search Products</label>
          <input id="pq" name="q" defaultValue={q} placeholder="Search a product or brand"
            style={{ flex: 1, minWidth: 0, minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 16, fontFamily: 'var(--font-body)' }} />
          <button type="submit" style={ui.btnGhost}>Search</button>
        </form>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
          <Link href={link({ c: undefined })} style={ui.chip(!category)}>All</Link>
          {PRODUCT_CATEGORIES.map(c => <Link key={c.key} href={link({ c: c.key })} style={ui.chip(category === c.key)}>{c.label}</Link>)}
        </div>

        {rows.length === 0 ? (
          <div style={{ ...ui.card, borderStyle: 'dashed', textAlign: 'center', padding: 28 }}>
            <p style={{ ...ui.sub, marginBottom: 14 }}>{q ? `Nothing found for "${q}".` : 'No products here yet.'} Using something you trust? Be the first to recommend it.</p>
            <Link href="/products/new" style={ui.btn}>Recommend a Product</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rows.map(({ p, s }) => (
              <Link key={p.id} href={`/products/${p.id}`} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8, textDecoration: 'none', color: '#0F1923' }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <ItemTile kind="product" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 15.5 }}>{p.name}</div>
                    <div style={{ fontSize: 13, color: '#64748B' }}>{[p.brand, categoryLabel(p.category)].filter(Boolean).join(' · ')}</div>
                  </div>
                  {s.mine && <span style={ui.pill('#EAF6FF', '#1877F2')}>You Recommend</span>}
                </div>
                {s.count > 0 ? <RecSummaryLine s={s} /> : <div style={{ fontSize: 13, color: '#64748B' }}>No recommendations yet</div>}
              </Link>
            ))}
          </div>
        )}
      </main>
    </NationalShell>
  )
}
