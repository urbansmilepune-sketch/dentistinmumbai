import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import DashboardShell from './DashboardShell'
import DashboardActivityTracker from './DashboardActivityTracker'
import PresencePing from '@/components/PresencePing'
import AdminViewBar from '@/components/AdminViewBar'
import { currentAdminView, adminViewState } from '@/lib/adminView'
import SupportButton from '@/components/SupportButton'
import { setupPct, firstMissingLiveStep, SETUP_LATER_COOKIE } from '@/lib/setupSteps'
import { isDemoEmail } from '@/lib/demo'
import { dentistAppMetadata, dentistAppViewport, INSTALL_PROMPT_CATCHER } from '@/lib/dentistApp'
import InstallAppBanner from '@/components/InstallAppBanner'
import PushAlertsCard from '@/components/PushAlertsCard'

export const metadata = dentistAppMetadata
export const viewport = dentistAppViewport

const DENTIST_FIELDS = 'id, slug, name, clinic_name, tier, trial_started_at, is_active, profile_photo, cover_photo, bio, whatsapp, maps_embed, city, consultation_fee, mci_number, onboarding_completed'

// Booking requests still waiting for the clinic to confirm or decline. Drives
// the red count on the Appointments tab. Scoped to the signed-in clinic's id.
async function countPending(admin: any, dentistId: string): Promise<number> {
  const { count, error } = await admin
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .eq('dentist_id', dentistId)
    .eq('status', 'pending')
  if (error) return 0
  return count ?? 0
}

// Runs before React hydrates so Chrome's one-time install event isn't missed.
const installCatcher = <script dangerouslySetInnerHTML={{ __html: INSTALL_PROMPT_CATCHER }} />

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/for-dentists/login')

  // Owner admin inside this dentist's panel from Admin (src/lib/adminView.ts):
  // show the orange bar, skip the setup wizard, and don't count the visit as
  // the dentist's own activity.
  if (await adminViewState() === 'expired') redirect('/api/admin-view/exit?why=time')
  const adminView = await currentAdminView()
  const topBar = adminView ? <AdminViewBar /> : null
  const tracking = adminView ? null : (<><DashboardActivityTracker /><PresencePing surface="clinic" /></>)

  // Service role for ALL row lookups in this layout (dentists + staff +
  // owner dentist). The user-bound client is RLS-gated, and the public
  // SELECT policy on dentists filters by `is_active = true` — which means
  // the demo dentist row (is_active stays false so it never appears on
  // the public city directory) is invisible to the user-bound client even
  // when the signed-in user IS the demo dentist. Service role bypasses
  // that and lets the !is_active bypass below actually fire.
  //
  // Safety: every query here is scoped by `.eq('email', user.email)` or
  // `.eq('id', staffRow.dentist_id)` (where staffRow was already matched
  // by user.email). The service role is never used to read a row the
  // authenticated user doesn't already own.
  const admin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  // Same two-tier lookup the auth callback uses: try dentists by email first
  // (the clinic owner), then fall back to clinic_staff for invited users.
  // Staff render the dashboard against the OWNER's dentist row — that's the
  // data their role is supposed to act on — while the shell uses staffRole
  // to scope the sidebar to features they're entitled to.
  const { data: dentist } = await admin
    .from('dentists')
    .select(DENTIST_FIELDS)
    .eq('email', user.email)
    .single()

  if (dentist) {
    // Dental students have no clinic: their home is dentistinindia.in
    // (3 Dec 2026). The database pins their city to 'student'.
    // No-clinic dentists ('no-clinic') have no clinic dashboard either.
    if (dentist.city === 'student' || dentist.city === 'no-clinic') redirect('https://dentistinindia.in/')
    // Demo profile bypass: the demo dentist row keeps is_active = false so
    // it never appears in public listings (which filter by is_active), but
    // we still want the signed-in demo user to reach the dashboard for
    // prospect walkthroughs. The /api/bookings rejection in tandem keeps
    // the row write-locked so the demo can't accrue real patient data.
    if (!dentist.is_active && !isDemoEmail(user.email)) redirect('/for-dentists/pending')
    const pct = setupPct(dentist)
    const pendingCount = await countPending(admin, dentist.id)

    // Setup gate (src/lib/setupSteps.ts). Photo, registration number, map and
    // fee are needed to go live. Until all four are done the dentist is sent to
    // the setup wizard, at the first missing step:
    //   • never opened the wizard → the intro screen.
    //   • otherwise → ?step=N.
    // "Finish later" in the wizard sets a 12-hour cookie, so they can use the
    // dashboard for the day and get asked again next time. This layout does NOT
    // wrap /onboard (sibling route), so no loop is possible.
    const missingStep = firstMissingLiveStep(dentist)
    const cookieStore = await cookies()
    const later = cookieStore.get(SETUP_LATER_COOKIE)?.value === '1'
    if (missingStep !== null && !later && !adminView && !isDemoEmail(user.email)) {
      redirect(dentist.onboarding_completed
        ? `/for-dentists/onboard?step=${missingStep}`
        : '/for-dentists/onboard')
    }
    return (
      <>
        {installCatcher}
        <DashboardShell dentist={dentist} completionPct={pct} staffRole={null} pendingCount={pendingCount} topBar={topBar}>
          <InstallAppBanner />
          <PushAlertsCard />
          {children}
        </DashboardShell>
        {tracking}
        <div className="dash-support-fab" style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 9999, display: 'flex' }}>
          <SupportButton />
        </div>
      </>
    )
  }

  // Staff fallback path — also keyed by user.email, also via the admin
  // client (staff have no self-read policy on clinic_staff in pre-RLS-
  // migration environments and the dentists table is gated as above).
  const { data: staffRow } = await admin
    .from('clinic_staff')
    .select('role, dentist_id, status')
    .ilike('email', user.email ?? '')
    .eq('status', 'active')
    .maybeSingle()

  if (!staffRow) {
    const email = user.email ?? ''
    redirect(`/for-dentists/register?email=${encodeURIComponent(email)}`)
  }

  const { data: ownerDentist } = await admin
    .from('dentists')
    .select(DENTIST_FIELDS)
    .eq('id', staffRow.dentist_id)
    .single()

  if (!ownerDentist) {
    // Staff row points at a missing dentist — stale invite from a deleted
    // clinic. Bounce to register so they can claim their own profile.
    const email = user.email ?? ''
    redirect(`/for-dentists/register?email=${encodeURIComponent(email)}`)
  }
  if (!ownerDentist.is_active) redirect('/for-dentists/pending')

  const pct = setupPct(ownerDentist)
  const pendingCount = await countPending(admin, ownerDentist.id)

  return (
    <>
      {installCatcher}
      <DashboardShell dentist={ownerDentist} completionPct={pct} staffRole={staffRow.role} pendingCount={pendingCount} topBar={topBar}>
        <InstallAppBanner />
        <PushAlertsCard />
        {children}
      </DashboardShell>
      {tracking}
      <div className="dash-support-fab" style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 9999, display: 'flex' }}>
        <SupportButton />
      </div>
    </>
  )
}
