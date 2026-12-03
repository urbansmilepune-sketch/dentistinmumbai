// "Verified dentist" badge (1 Dec 2026). Shown only when our team has
// checked the dentist's State Dental Council registration (is_verified).
// Server-safe: plain markup, no hooks.

export default function VerifiedBadge({ size = 'md', label = 'Verified Dentist' }: { size?: 'sm' | 'md'; label?: string }) {
  const sm = size === 'sm'
  return (
    <span title="State Dental Council registration checked by DentistIn" style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, padding: sm ? '1px 7px 1px 3px' : '3px 10px 3px 4px',
      borderRadius: 999, background: '#EFF6FF', color: '#1D4ED8', fontSize: sm ? 11 : 12.5, fontWeight: 700,
      whiteSpace: 'nowrap', verticalAlign: 'middle', lineHeight: 1.4,
    }}>
      <span aria-hidden="true" style={{ display: 'inline-grid', placeItems: 'center', width: sm ? 14 : 17, height: sm ? 14 : 17, borderRadius: '50%', background: '#1D4ED8', color: '#fff', fontSize: sm ? 9 : 10.5, fontWeight: 800 }}>✓</span>
      {label}
    </span>
  )
}
