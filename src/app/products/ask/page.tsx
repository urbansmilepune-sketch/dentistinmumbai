import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { PRODUCT_CATEGORIES, isCategory } from '@/lib/products'
import AskProductForm from './AskProductForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Ask Colleagues | DentistIn India' }, robots: { index: false, follow: false } }

// "Which apex locator do you trust?" (screen 5 of the approved mockup). Posts
// a question to the home feed; colleagues answer and can point at a product.
export default async function AskProductPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/products/ask" title="Product recommendations are for dentists" />
  const { c } = await searchParams
  return (
    <NationalShell>
      <main style={{ ...ui.page, maxWidth: 560 }}>
        <Link href="/products" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>‹ Products</Link>
        <h1 style={{ ...ui.h1, marginTop: 10 }}>Ask colleagues which product</h1>
        <p style={{ ...ui.sub, marginBottom: 16 }}>Your question goes to the feed. Dentists answer in their own words and can point to the product they use.</p>
        <AskProductForm categories={PRODUCT_CATEGORIES} initialCategory={isCategory(c) ? c : ''} />
      </main>
    </NationalShell>
  )
}
