// Tiny helper used by the dentist-scoped API routes (locations, staff).
// Returns the dentist row that owns the current session, or null if the
// caller isn't a logged-in dentist. We use the user-bound supabase client
// (RLS-aware) for the auth check and the dentists lookup — both queries are
// safe under RLS because a dentist can always read their own row.
import { createClient } from '@/lib/supabase/server'
import { resolveCurrentDentist } from '@/lib/currentDentist'

export type DentistOwner = {
  id: string
  email: string
  slug: string
  name: string | null
  clinic_name: string | null
  city: string | null
}

export async function getDentistOwner(): Promise<DentistOwner | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return null

  const { data } = await supabase
    .from('dentists')
    .select('id, email, slug, name, clinic_name, city')
    .eq('email', user.email)
    // Branch profiles can share one email: use the oldest (main) profile, the
    // same as the app, instead of failing when more than one row matches.
    .order('created_at', { ascending: true })
    .limit(1)

  return (data?.[0] as DentistOwner) ?? null
}

/**
 * Like getDentistOwner, but an active clinic team member (receptionist or
 * associate, Dec 2026) gets their owner's clinic too, the same way the
 * dashboard resolves it. Only for routes every team role may use, such as
 * changing an appointment's status or sending a recall reminder.
 */
export async function getClinicOwner(): Promise<DentistOwner | null> {
  const own = await getDentistOwner()
  if (own) return own
  const supabase = await createClient()
  const row = await resolveCurrentDentist<DentistOwner>(supabase, 'id, email, slug, name, clinic_name, city')
  if (!row) return null
  const { __staffRole: _role, ...owner } = row
  void _role
  return owner as DentistOwner
}
