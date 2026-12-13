import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import MessagesApp from '@/components/national/messages/MessagesApp'
import { getViewerDentist, isNationalRequest } from '@/lib/national'
import { messagesEnabled } from '@/lib/dentistMessages'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Messages | DentistIn India' }, robots: { index: false, follow: false } }

// /messages — private dentist-to-dentist chats (3 Dec 2026). Chats and
// Requests on the left, the open chat on the right (one at a time on phones).
export default async function MessagesPage() {
  if (!(await isNationalRequest()) || !messagesEnabled()) notFound()
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/messages" title="Messages are for dentists" />
  return (
    <NationalShell badge="Messages">
      <MessagesApp meId={viewer.id} initial={{ kind: 'inbox' }} />
    </NationalShell>
  )
}
