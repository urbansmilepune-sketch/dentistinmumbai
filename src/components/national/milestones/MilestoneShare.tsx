'use client'

// Share a milestone outside DentistIn: WhatsApp, Instagram story, LinkedIn,
// copy link (6 Dec 2026). The picture is /api/og/milestone/<id>; the link
// opens /milestone/<id>, which carries the clinic's booking link.

import { NATIONAL_ORIGIN } from '@/config/cities'
import ShareMenu from '../ShareMenu'

export default function MilestoneShare({ id, title, dentistId, compact = false }: { id: string; title: string; dentistId: string; compact?: boolean }) {
  const url = `${NATIONAL_ORIGIN}/milestone/${id}`
  function track() {
    fetch('/api/analytics/track', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dentist_id: dentistId, event_type: 'milestone_share' }),
    }).catch(() => {})
  }
  return (
    <ShareMenu
      url={url}
      whatsappText={`${title}. Thank you to every patient and colleague who made it possible.\n${url}`}
      tweetText={title}
      storyImageUrl={`/api/og/milestone/${id}?format=story`}
      storyFileName="my-milestone.png"
      label="Make Status Card"
      title="Share Your Milestone"
      compact={compact}
      onShare={track}
    />
  )
}
