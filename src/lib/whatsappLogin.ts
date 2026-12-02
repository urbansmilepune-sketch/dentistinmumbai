// WhatsApp login for dentists (2 Dec 2026). The dentist types their mobile
// number, gets a 6-digit code on WhatsApp (Meta "Authentication" template
// dentist_login_code, sent through MSG91), and is signed in to the account
// whose email is on the dentist profile with that number.
//
// Codes reuse the email_otps table, keyed on that profile's email, so the
// expiry, attempt limits and burn-after-use rules are the same as email codes.
//
// Switch: NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED=true (shows the button and
// allows the routes). If WhatsApp can't deliver, the code goes by SMS with
// the existing dentist OTP template.

import type { SupabaseClient } from '@supabase/supabase-js'

export function whatsappLoginEnabled(): boolean {
  return process.env.NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED === 'true'
}

/** Last 10 digits of an Indian mobile, or '' if it isn't one. */
export function mobile10(v: unknown): string {
  const d = String(v ?? '').replace(/\D/g, '').slice(-10)
  return /^[6-9]\d{9}$/.test(d) ? d : ''
}

export type PhoneMatch =
  | { kind: 'one'; email: string }
  | { kind: 'none' }
  | { kind: 'many' }

/**
 * The active dentist profile with this number (phone or WhatsApp field).
 * Stored numbers vary ("+91 99751 91883", "099751-91883"), so match the ten
 * digits loosely, then confirm on digits only (same as the WhatsApp webhook).
 * Several profiles with one email (branches) count as one.
 */
export async function dentistForPhone(db: SupabaseClient, phone10: string): Promise<PhoneMatch> {
  const loose = `%${phone10.split('').join('%')}%`
  const { data, error } = await db.from('dentists')
    .select('email, phone, whatsapp, is_active')
    .or(`phone.ilike.${loose},whatsapp.ilike.${loose}`)
    .limit(20)
  if (error) throw new Error(error.message)
  const emails = new Set(
    ((data || []) as Array<Record<string, unknown>>)
      .filter(d => d.is_active !== false && d.email && (mobile10(d.phone) === phone10 || mobile10(d.whatsapp) === phone10))
      .map(d => String(d.email).trim().toLowerCase()),
  )
  if (emails.size === 0) return { kind: 'none' }
  if (emails.size > 1) return { kind: 'many' }
  return { kind: 'one', email: [...emails][0] }
}
