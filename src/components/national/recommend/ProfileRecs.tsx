// Recommendation sections for a dentist's pages (screen 4 of the approved
// mockup): "Recommended by colleagues" when they are a visiting consultant,
// and "<Name> recommends" for what they vouch for. Dentists only: patients
// never see these, so no recommendation reads as an advert to patients.

import RecommendButton, { type RecommendAccess } from './RecommendButton'
import { GivenList, RecList } from './RecViews'
import { adminDb, ui } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import {
  CONNECTIONS, USED_HOW, canRecommend, loadRecsBy, loadRecsFor, recommendationsReady,
} from '@/lib/recommendations'

interface Props {
  dentist: { id: string; name: string; slug: string }
  viewerId: string
  /** Also list what this dentist recommends (profile page, not the consultant page). */
  showGiven?: boolean
}

export default async function ProfileRecs({ dentist, viewerId, showGiven = true }: Props) {
  const db = adminDb()
  if (!(await recommendationsReady(db))) return null
  const [{ data: cp }, received, given] = await Promise.all([
    db.from('consultant_profiles').select('dentist_id').eq('dentist_id', dentist.id).maybeSingle(),
    loadRecsFor('consultant', [dentist.id], db),
    showGiven ? loadRecsBy(dentist.id, db) : Promise.resolve([]),
  ])
  const isConsultant = !!cp
  const isOwner = viewerId === dentist.id
  const mine = received.find(r => r.by.id === viewerId) || null
  const counted = received.filter(r => r.connection !== 'paid').length
  const access: RecommendAccess = (await canRecommend(viewerId, db)) ? 'yes' : 'verify'
  const firstName = drName(dentist.name)
  const givenShown = given.filter(g => g.item)
  if (!isConsultant && !givenShown.length) return null

  return (
    <>
      {isConsultant && (received.length > 0 || !isOwner) && (
        <section id="recommended" style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 6, scrollMarginTop: 80 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ ...ui.h2, margin: 0, fontSize: 16 }}>
              Recommended by colleagues{counted ? ` · ${counted}` : ''}
            </h2>
            {!isOwner && (
              <RecommendButton itemType="consultant" itemId={dentist.id} itemTitle={firstName} noun="consultant" access={access}
                mine={mine ? { usedHow: mine.usedHow, reason: mine.reason, connection: mine.connection } : null}
                usedOptions={USED_HOW.consultant} connections={CONNECTIONS} next={`/professional/${dentist.slug}`} compact />
            )}
          </div>
          {received.length
            ? <RecList recs={received} />
            : <p style={{ ...ui.sub, fontSize: 14 }}>No recommendations yet. Worked with {firstName}? Be the first to recommend them.</p>}
          {isOwner && <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Only dentists see this. You cannot edit or hide what colleagues write.</p>}
        </section>
      )}
      {givenShown.length > 0 && (
        <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ ...ui.h2, margin: 0, fontSize: 16 }}>{isOwner ? 'You recommend' : `${firstName} recommends`}</h2>
          <GivenList recs={givenShown} />
        </section>
      )}
    </>
  )
}
