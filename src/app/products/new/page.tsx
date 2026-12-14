import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { recommendGate } from '@/lib/recommendations'
import { blockReason } from '@/components/national/recommend/blockReason'
import { PRODUCT_CATEGORIES } from '@/lib/products'
import AddProductForm from './AddProductForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Recommend a Product | DentistIn India' }, robots: { index: false, follow: false } }

// Step 1 of recommending a product that may not be listed yet: find it, or
// add it (name, brand, category). Then the product page opens the
// Recommend sheet.
export default async function NewProductPage() {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/products/new" title="Product recommendations are for dentists" />
  const blocked = blockReason(await recommendGate(viewer.id))
  return (
    <NationalShell>
      <main style={{ ...ui.page, maxWidth: 560 }}>
        <Link href="/products" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>‹ Products</Link>
        <h1 style={{ ...ui.h1, marginTop: 10 }}>Recommend a Product</h1>
        <p style={{ ...ui.sub, marginBottom: 16 }}>A material, instrument, machine or software you have used for at least 3 months.</p>
        {!blocked
          ? <AddProductForm categories={PRODUCT_CATEGORIES} />
          : (
            <div style={ui.card}>
              <h2 style={{ ...ui.h2, margin: '0 0 6px', fontSize: 16 }}>{blocked.title}</h2>
              <p style={{ ...ui.sub, margin: '0 0 12px' }}>{blocked.body}</p>
              <Link href={`${blocked.href}?next=${encodeURIComponent('/products/new')}`} style={ui.btn}>{blocked.cta}</Link>
            </div>
          )}
      </main>
    </NationalShell>
  )
}
