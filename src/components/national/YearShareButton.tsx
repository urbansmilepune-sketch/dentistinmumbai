'use client'

// Share button for "My 2026 on DentistIn" (Year in Review, 6 Dec 2026).
// The preview picture is /api/og/year/<slug>; shares are logged as year_share.

import { NATIONAL_ORIGIN } from '@/config/cities'
import ShareMenu from './ShareMenu'

export default function YearShareButton({ slug, year, dentistId, line }: { slug: string; year: number; dentistId: string; line: string }) {
  const url = `${NATIONAL_ORIGIN}/year/${slug}?y=${year}`
  function track() {
    fetch('/api/analytics/track', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dentist_id: dentistId, event_type: 'year_share' }),
    }).catch(() => {})
  }
  return (
    <ShareMenu
      url={url}
      whatsappText={`My ${year} on DentistIn India${line ? `: ${line}` : ''}. Thank you to every colleague who learnt and shared with me.\n${url}`}
      tweetText={`My ${year} on DentistIn India`}
      storyImageUrl={`/api/og/year/${slug}?y=${year}&format=story`}
      storyFileName={`my-${year}-on-dentistin.png`}
      label="Share My Year"
      title="Share My Year"
      primary
      onShare={track}
    />
  )
}
