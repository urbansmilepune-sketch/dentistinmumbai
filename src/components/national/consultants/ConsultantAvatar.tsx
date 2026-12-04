import { initialsOf } from '@/lib/national'

// Round photo or initials for the consultant pages.
export default function ConsultantAvatar({ name, photo, size = 48 }: { name: string; photo: string | null; size?: number }) {
  return (
    <span style={{ width: size, height: size, flexShrink: 0, borderRadius: '50%', overflow: 'hidden', background: '#095C99', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: Math.round(size * 0.34) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initialsOf(name)}
    </span>
  )
}

export function VerifiedPill({ long }: { long?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11.5, fontWeight: 700, color: '#095C99', background: '#E6F6F4', borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>
      ✓ {long ? 'State Dental Council verified' : 'Verified'}
    </span>
  )
}
