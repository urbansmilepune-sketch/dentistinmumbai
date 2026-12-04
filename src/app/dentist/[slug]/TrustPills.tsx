// SECTION 5 — Trust pills. Only pills backed by real data render; if every
// pill is empty the whole row is hidden (caller renders nothing because this
// returns null).

import { NAVY } from './profileTheme'
import { CardIcon, LanguagesIcon, GenderMaleIcon, GenderFemaleIcon } from './profileIcons'

// The old "State Dental Council Verified" pill was removed on 3 Dec 2026:
// it showed for every listed dentist. The registration check is now a quiet
// line under the name (TrustLines), shown only after a real check.
interface Props {
  emiAvailable: boolean
  languages: string[]
  gender: string | null
}

const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '7px 12px', borderRadius: 999,
  background: '#fff', border: '1px solid var(--border)',
  fontSize: 12.5, fontWeight: 600, color: NAVY,
}

export default function TrustPills({ emiAvailable, languages, gender }: Props) {
  const g = (gender || '').toLowerCase()
  const showGender = g === 'male' || g === 'female'
  const langs = (languages || []).filter(l => l && l.trim())

  if (!emiAvailable && langs.length === 0 && !showGender) return null

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {emiAvailable && (
        <span style={{ ...pill, background: '#FEF9EC', borderColor: '#FCE8B6', color: '#92400E' }}>
          <CardIcon size={15} color="#B45309" /> EMI Available
        </span>
      )}
      {langs.length > 0 && (
        <span style={pill}>
          <LanguagesIcon size={14} color="#095C99" /> {langs.join(', ')}
        </span>
      )}
      {showGender && (
        <span style={pill}>
          {g === 'male'
            ? <GenderMaleIcon size={14} color="#095C99" />
            : <GenderFemaleIcon size={14} color="#095C99" />}
          {g === 'male' ? 'Male Dentist' : 'Female Dentist'}
        </span>
      )}
    </div>
  )
}
