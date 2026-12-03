import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import ItemTile from '@/components/national/recommend/ItemTile'
import RecommendButton, { type RecommendAccess } from '@/components/national/recommend/RecommendButton'
import { RecList, RecSummaryLine } from '@/components/national/recommend/RecViews'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { categoryLabel, loadProduct } from '@/lib/products'
import { CONNECTIONS, USED_HOW, canRecommend, followingSet, loadRecsFor, summarise } from '@/lib/recommendations'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Product | DentistIn India',
  robots: { index: false, follow: false },
}

// One product: who recommends it, in their words, with each connection
// shown (screen 2 of the approved mockup). Dentists only.
export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const { id } = await params
  const { r } = await searchParams
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/products/${id}`} title="Product recommendations are for dentists" />
  const product = await loadProduct(id)
  if (!product) notFound()
  if (product.status === 'merged' && product.mergedInto) redirect(`/products/${product.mergedInto}`)
  if (product.status !== 'live') notFound()

  const [recs, follows, allowed] = await Promise.all([loadRecsFor('product', [product.id]), followingSet(viewer.id), canRecommend(viewer.id)])
  const s = summarise(recs, viewer.id, follows)
  const access: RecommendAccess = allowed ? 'yes' : 'verify'
  const title = product.brand ? `${product.name} (${product.brand})` : product.name

  return (
    <NationalShell>
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href={`/products?c=${product.category}`} style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>‹ {categoryLabel(product.category)}</Link>
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <ItemTile kind="product" size={48} />
            <div style={{ minWidth: 0 }}>
              <h1 style={{ ...ui.h1, fontSize: 22, margin: 0 }}>{product.name}</h1>
              <div style={{ fontSize: 14, color: '#475569' }}>{[product.brand, categoryLabel(product.category)].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          {s.count > 0 && <RecSummaryLine s={s} showQuote={false} />}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <RecommendButton itemType="product" itemId={product.id} itemTitle={title} noun="product" access={access}
              mine={s.mine ? { usedHow: s.mine.usedHow, reason: s.mine.reason, connection: s.mine.connection } : null}
              usedOptions={USED_HOW.product} connections={CONNECTIONS} next={`/products/${product.id}`} autoOpen={r === '1'} />
            <Link href={`/products/ask?c=${product.category}`} style={{ ...ui.btnGhost, minHeight: 44 }}>Ask colleagues</Link>
          </div>
        </section>

        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 style={{ ...ui.h2, margin: 0, fontSize: 16 }}>What dentists say</h2>
          {recs.length
            ? <RecList recs={recs} />
            : <p style={{ ...ui.sub, fontSize: 14 }}>No recommendations yet. Used it for 3 months or more? Be the first.</p>}
        </section>
        <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Only verified dentists who have used a product can recommend it. Companies cannot add, edit, hide or reorder recommendations.</p>
      </main>
    </NationalShell>
  )
}
