'use client'

// "Share My Rank Card" for a dentist's own contest entry: WhatsApp status,
// Instagram story picture, copy link. The picture is /api/og/contest/<id>,
// which shows the dentist's own photo and the entry title, never a case
// photo, so no patient face reaches a status update.
import { NATIONAL_ORIGIN } from '@/config/cities'
import ShareMenu from '../ShareMenu'

export default function RankCardShare({ entryId, track, rank, trackLabel }: { entryId: string; track: string; rank?: number; trackLabel: string }) {
  const url = `${NATIONAL_ORIGIN}/contests/e/${entryId}?ref=CONTEST-CARD`
  const q = track && track !== 'national' ? `track=${encodeURIComponent(track)}&` : ''
  const brag = rank ? `I'm ranked #${rank} in ${trackLabel} on DentistIn Contests.` : `I've entered DentistIn Contests.`
  return (
    <ShareMenu
      url={url}
      whatsappText={`${brag} Verified dentists, like my entry here:\n${url}`}
      tweetText={brag}
      storyImageUrl={`/api/og/contest/${entryId}?${q}format=story`}
      storyFileName={`dentistin-rank-${entryId.slice(0, 8)}.png`}
      label={rank ? 'Share My Rank Card' : 'Share My Entry Card'}
      title="Share your rank"
      primary
    />
  )
}
