import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import { PostCard } from '@/components/national/home/Feed'
import { getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadOnePost } from '@/lib/dentistHome'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Post | DentistIn India' }, robots: { index: false, follow: false } }

// /posts/<id> (7 Dec 2026): one Question or Update with every reply, the
// same as the app's post screen. Reply and welcome alerts link here.
export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const { id } = await params
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next={`/posts/${id}`} title="A post from a colleague" />
  const post = await loadOnePost(id, viewer.id)
  return (
    <NationalShell badge="Post">
      <main style={{ ...ui.page, maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href="/" style={{ fontSize: 14, fontWeight: 700, color: '#1D4ED8', textDecoration: 'none' }}>← Home</Link>
        {post ? <PostCard it={post} meId={viewer.id} startOpen /> : (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 style={{ ...ui.h1, fontSize: 22 }}>This post is not available</h1>
            <p style={ui.sub}>It may have been deleted by its author.</p>
          </section>
        )}
      </main>
    </NationalShell>
  )
}
