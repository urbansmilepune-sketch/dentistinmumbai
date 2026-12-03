// Same list as the website (src/lib/dentalSpecialties.ts). Slugs must match.
export const SPECIALTIES: Array<{ slug: string; label: string }> = [
  { slug: 'implants', label: 'Implants' },
  { slug: 'orthodontics', label: 'Orthodontics' },
  { slug: 'endodontics', label: 'Endodontics' },
  { slug: 'cosmetic', label: 'Cosmetic & Aesthetic' },
  { slug: 'prosthodontics', label: 'Prosthodontics' },
  { slug: 'periodontics', label: 'Periodontics' },
  { slug: 'oral-surgery', label: 'Oral Surgery' },
  { slug: 'pediatric', label: 'Pediatric' },
  { slug: 'general', label: 'General Dentistry' },
  { slug: 'full-mouth', label: 'Full-Mouth Rehab' },
]

export const PHOTO_KINDS: Array<{ kind: 'before' | 'after' | 'xray_before' | 'xray_after'; label: string }> = [
  { kind: 'before', label: 'Before' },
  { kind: 'after', label: 'After' },
  { kind: 'xray_before', label: 'X-ray before' },
  { kind: 'xray_after', label: 'X-ray after' },
]
