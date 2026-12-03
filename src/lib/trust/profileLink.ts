// Patient-facing "Profile and reviews" link (3 Dec 2026, quiet credibility).
// Put inside messages patients already get (appointment WhatsApp, Rx footer)
// so a patient who wants to check the dentist can, without any poster or
// badge. Always the dentist's own city domain.
import { cityOrigin, getCityBySlug } from '@/config/cities'

export function dentistProfileUrl(slug: string | null | undefined, citySlug: string | null | undefined): string | null {
  const s = String(slug || '').trim()
  if (!s) return null
  return `${cityOrigin(getCityBySlug(citySlug || null))}/dentist/${encodeURIComponent(s)}`
}

/** Short form for print: "dentistinpune.in/dentist/dr-x". */
export function dentistProfileShort(slug: string | null | undefined, citySlug: string | null | undefined): string | null {
  const url = dentistProfileUrl(slug, citySlug)
  return url ? url.replace(/^https:\/\//, '') : null
}

/**
 * The appointment WhatsApp with the profile link is a new Meta template
 * (appointment_confirmed_link). It is used only after it is approved and
 * PROFILE_LINK_WHATSAPP_ENABLED=true; otherwise the old template goes.
 */
export function profileLinkWhatsAppEnabled(): boolean {
  return process.env.PROFILE_LINK_WHATSAPP_ENABLED === 'true'
}
