import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { canRecommend } from '@/lib/recommendations'
import { PRODUCT_CATEGORIES } from '@/lib/products'
import AddProductForm from './AddProductForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Recommend a product | DentistIn India', robots: { index: false, follow: false } }

// Step 1 of recommending a product that may not be listed yet: find it, or
// add it (name, brand, category). Then the product page opens the
// Recommend sheet.
export default async function NewProductPage() {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/products/new" title="Product recommendations are for dentists" />
  const allowed = await canRecommend(viewer.id)
  return (
    <NationalShell>
      <main style={{ ...ui.page, maxWidth: 560 }}>
        <Link href="/products" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>‹ Products</Link>
        <h1 style={{ ...ui.h1, marginTop: 10 }}>Recommend a product</h1>
        <p style={{ ...ui.sub, marginBottom: 16 }}>A material, instrument, machine or software you have used for at least 3 months.</p>
        {allowed
          ? <AddProductForm categories={PRODUCT_CATEGORIES} />
          : (
            <div style={ui.card}>
              <p style={{ ...ui.sub, margin: '0 0 12px' }}>Only dentists whose registration we have checked can recommend. It takes a minute to send your number.</p>
              <Link href="/verify" style={ui.btn}>Verify my registration</Link>
            </div>
          )}
      </main>
    </NationalShell>
  )
}
