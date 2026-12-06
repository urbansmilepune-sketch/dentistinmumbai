import { redirect, notFound } from 'next/navigation'
import { getViewerDentist, isNationalRequest } from '@/lib/national'

// dentistinindia.in/year: opens the signed-in dentist's own Year in Review.
export const dynamic = 'force-dynamic'

export default async function MyYearPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=year')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fyear')
  if (!viewer.is_active) notFound()
  const { y } = await searchParams
  redirect(`/year/${viewer.slug}${y ? `?y=${encodeURIComponent(y)}` : ''}`)
}
