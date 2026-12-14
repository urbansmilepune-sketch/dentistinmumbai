import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import MessagesApp from '@/components/national/messages/MessagesApp'
import { adminDb, getViewerDentist, isNationalRequest } from '@/lib/national'
import { convBetween, messagesEnabled } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Message a Dentist | DentistIn India' }, robots: { index: false, follow: false } }

// /messages/to/<slug> — the "Message" button on profiles, case pages and
// expert cards. Opens the existing chat, or a new one ready to write.
export default async function MessageToPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isNationalRequest()) || !messagesEnabled()) notFound()
  const { slug } = await params
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/messages/to/${slug}`} title="Messages are for dentists" />
  const db = adminDb()
  const { data: other } = await db.from('dentists').select('id').eq('slug', decodeURIComponent(slug)).maybeSingle()
  if (other?.id && other.id !== viewer.id) {
    const conv = await convBetween(db, viewer.id, other.id as string)
    if (conv) redirect(`/messages/${conv.id}`)
  }
  return (
    <NationalShell badge="Messages">
      <MessagesApp meId={viewer.id} initial={{ kind: 'to', slug: decodeURIComponent(slug) }} />
    </NationalShell>
  )
}
