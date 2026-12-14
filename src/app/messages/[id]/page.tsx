import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import MessagesApp from '@/components/national/messages/MessagesApp'
import { getViewerDentist, isNationalRequest } from '@/lib/national'
import { messagesEnabled } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Messages | DentistIn India' }, robots: { index: false, follow: false } }

// /messages/<conversation id> — one chat (phone alerts and WhatsApp links land here).
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isNationalRequest()) || !messagesEnabled()) notFound()
  const { id } = await params
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/messages/${id}`} title="Messages are for dentists" />
  return (
    <NationalShell badge="Messages">
      <MessagesApp meId={viewer.id} initial={{ kind: 'chat', id }} />
    </NationalShell>
  )
}
