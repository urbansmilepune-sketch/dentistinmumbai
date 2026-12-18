// What patients see (18 Dec 2026). A dentist can switch off items on their
// public profile; dentists.hidden_fields holds the keys switched OFF.
// Name, clinic, area and the Book button always show.
//
// Hidden items stay saved (prescriptions, bills, booking alerts all still
// use them). Only patient-facing pages on the city sites apply this.

export const VISIBILITY_ITEMS = [
  { key: 'phone', label: 'Phone Number', on: 'Call button on your profile', off: 'Hidden: patients book or WhatsApp instead' },
  { key: 'whatsapp', label: 'WhatsApp Button', on: 'Chat button on your profile', off: 'Hidden: patients use Book only' },
  { key: 'address', label: 'Full Address & Map', on: 'Street address and directions', off: 'Hidden: only your area shows' },
  { key: 'fee', label: 'Consultation Fee', on: '₹ shown on profile and search', off: 'Hidden: shows "Fee on Enquiry"' },
  { key: 'prices', label: 'Treatment Prices', on: 'Prices in Treatments & Fees', off: 'Hidden: treatments listed, no prices' },
  { key: 'reg', label: 'Registration Number', on: 'State Dental Council number', off: 'Hidden: "Verified" tick still shows' },
  { key: 'experience', label: 'Years of Experience', on: 'e.g. 12 years experience', off: 'Hidden from patients' },
  { key: 'photo', label: 'Profile Photo', on: 'Your face on profile and cards', off: 'Hidden: your initials show instead' },
  { key: 'gender', label: 'Gender', on: 'Used in "female dentist" search', off: 'Hidden from patients' },
  { key: 'reviews', label: 'Patient Reviews', on: 'Stars and review text', off: 'Hidden from patients' },
  { key: 'gallery', label: 'Clinic Photos', on: 'Gallery tab', off: 'Hidden from patients' },
  { key: 'hours', label: 'Opening Hours', on: 'Hours and Open Now badge', off: 'Hidden from patients' },
] as const

export type VisibilityKey = (typeof VISIBILITY_ITEMS)[number]['key']

const KEYS = new Set<string>(VISIBILITY_ITEMS.map(i => i.key))

/** The six asked about in new-profile setup; the rest live in Edit Profile. */
export const SETUP_VISIBILITY_KEYS: VisibilityKey[] = ['phone', 'whatsapp', 'address', 'fee', 'reg', 'photo']

/** Keep only known keys, no duplicates. Safe on null / junk. */
export function cleanHiddenFields(v: unknown): VisibilityKey[] {
  if (!Array.isArray(v)) return []
  return [...new Set(v.filter((k): k is VisibilityKey => typeof k === 'string' && KEYS.has(k)))]
}

export function isHidden(d: { hidden_fields?: unknown } | null | undefined, key: VisibilityKey): boolean {
  return cleanHiddenFields(d?.hidden_fields).includes(key)
}

/**
 * Copy of a dentists row (any subset of columns) with the hidden items
 * blanked, so every page and the Google data built from it simply see
 * "not filled in". Reviews are blanked by the caller (separate query).
 * Use isHidden(d, 'whatsapp') before falling back from whatsapp to phone.
 */
export function applyPatientVisibility<T>(d: T): T {
  if (!d || typeof d !== 'object') return d
  const row = d as Record<string, unknown>
  const hidden = cleanHiddenFields(row.hidden_fields)
  if (hidden.length === 0) return d
  const out: Record<string, unknown> = { ...row }
  const blank = (...cols: string[]) => { for (const c of cols) if (c in out) out[c] = null }
  for (const key of hidden) {
    switch (key) {
      case 'phone': blank('phone'); break
      case 'whatsapp': blank('whatsapp'); break
      case 'address': blank('address', 'maps_embed', 'lat', 'lng'); break
      case 'fee': blank('consultation_fee'); break
      case 'prices':
        if (Array.isArray(out.dentist_treatments)) {
          out.dentist_treatments = (out.dentist_treatments as Record<string, unknown>[])
            .map(t => ({ ...t, fee_from: null, fee_to: null }))
        }
        break
      case 'reg': blank('mci_number', 'registration_number', 'mci_registration'); break
      case 'experience': blank('experience_years'); break
      case 'photo': blank('profile_photo', 'profile_photo_url'); break
      case 'gender': blank('gender'); break
      case 'gallery': if ('gallery_photos' in out) out.gallery_photos = []; break
      case 'hours': blank('working_hours'); break
      case 'reviews': break
    }
  }
  return out as T
}

/** A clinic_locations row under a dentist who hid phone / address / hours. */
export function applyLocationVisibility<T>(loc: T, dentist: { hidden_fields?: unknown }): T {
  const hidden = cleanHiddenFields(dentist?.hidden_fields)
  if (!loc || hidden.length === 0) return loc
  const out = { ...(loc as Record<string, unknown>) }
  if (hidden.includes('phone') && 'phone' in out) out.phone = null
  if (hidden.includes('address') && 'address' in out) out.address = null
  if (hidden.includes('hours') && 'working_hours' in out) out.working_hours = null
  return out as T
}
