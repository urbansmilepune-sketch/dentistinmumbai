import type { Metadata } from 'next'
import ProtectedPhoto from '@/components/national/ProtectedPhoto'
import MarkedPhotoButton from '@/components/national/MarkedPhotoButton'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import AskButton from '@/components/national/contests/AskButton'
import LikeButton from '@/components/national/contests/LikeButton'
import RankCardShare from '@/components/national/contests/RankCardShare'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { contestsEnabled, contestTypes, eligibilityOf, loadEntry, MAX_ASKS } from '@/lib/contests'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { robots: { index: false, follow: false } }

// /contests/e/[id]: one contest entry, where the "Ask for likes" WhatsApp
// link lands (?ref=CONTEST-WA). Verified dentists like it here; anyone else
// is asked to join or get verified, which is the point of the contest.
export default async function EntryPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isNationalRequest())) notFound()
  if (!contestsEnabled()) notFound()
  const { id } = await params
  const viewer = await getViewerDentist()
  const db = adminDb()
  const entry = await loadEntry(id, viewer?.id || null, db)
  if (!entry) notFound()
  const [{ types }, el, asks] = await Promise.all([
    contestTypes(db),
    viewer ? eligibilityOf(viewer.id, db) : Promise.resolve(null),
    entry.mine ? db.from('contest_asks').select('id', { count: 'exact', head: true }).eq('entry_id', id) : Promise.resolve({ count: 0 }),
  ])
  const typeName = types.find(t => t.slug === entry.typeSlug)?.name || 'DentistIn Contests'

  return (
    <NationalShell badge="Contests">
      <main style={{ ...ui.page, maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link href={`/contests?type=${entry.typeSlug}`} style={{ fontSize: 14, color: '#1D4ED8' }}>← {typeName} leaderboard</Link>
        <article style={{ ...ui.card, padding: 0, overflow: 'hidden' }}>
          {entry.photo && (
            <ProtectedPhoto src={entry.photo} alt={entry.title} style={{ width: '100%', maxHeight: 420, objectFit: 'cover', display: 'block' }} />
          )}
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h1 style={{ ...ui.h1, fontSize: 22, margin: 0 }}>{entry.title}</h1>
            <span style={{ fontSize: 14, color: '#475569' }}>{entry.name}{entry.cityName ? ` · ${entry.cityName}` : ''} · {entry.likes} verified likes</span>
            {entry.caseHref && <Link href={entry.caseHref} style={ui.btnGhost}>See The Full Case</Link>}
            {viewer && entry.photo && !entry.caseHref && <MarkedPhotoButton src={`contest:${entry.id}`} />}

            {entry.mine ? (
              <>
                <RankCardShare entryId={entry.id} track="national" trackLabel="All India" />
                {entry.likesOpen && <AskButton entryId={entry.id} left={Math.max(0, MAX_ASKS - (asks.count ?? 0))} />}
              </>
            ) : !entry.likesOpen ? (
              <p style={ui.sub}>Likes for this month are closed.</p>
            ) : !viewer ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ ...ui.sub, fontSize: 14 }}>Only verified dentists can like. Join DentistIn free with your registration certificate.</p>
                <Link href="/join?ref=CONTEST-WA" style={ui.btn}>Join Free To Like</Link>
                <Link href={`/for-dentists/login?next=/contests/e/${entry.id}`} style={ui.btnGhost}>I Already Have An Account</Link>
                <LikeButton entryId={entry.id} liked={false} likes={entry.likes} disabled />
              </div>
            ) : el && !el.canLike ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ ...ui.sub, fontSize: 14 }}>Only dentists with the verification badge can like. Upload your registration certificate to get it.</p>
                <Link href={`/verify?next=/contests/e/${entry.id}`} style={{ ...ui.btn, background: '#FFF8E6', color: '#5B4300', border: '1px solid #F1C76B' }}>Get Verified To Like</Link>
              </div>
            ) : (
              <LikeButton entryId={entry.id} liked={entry.liked} likes={entry.likes} />
            )}
          </div>
        </article>
        <p style={{ ...ui.sub, fontSize: 13 }}>Most likes from verified dentists wins. One like per dentist. Who liked stays private.</p>
      </main>
    </NationalShell>
  )
}
