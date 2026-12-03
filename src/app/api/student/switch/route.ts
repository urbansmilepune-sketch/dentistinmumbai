// POST /api/student/switch — "Switch to Practising" (3 Dec 2026).
//
// A dental student who has graduated adds their State Dental Council
// registration and the clinic they practise at. The same dentists row turns
// into a practising dentist (account_type 'dentist'), so followers, cases
// and comments stay. The clinic goes on its city site, or on dentistin.in
// for a town with no city site (same routing as sign-up, PR #119). Our team
// checks the number as for every dentist (Admin > Verify) before
// "Registration checked" shows.
//
// Works for the website (cookie session) and the app (Bearer token).

import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { CITY_CONFIGS, CATCH_ALL_CITY, type CitySlug } from '@/config/cities'
import { appDentist } from '@/lib/appApi'
import { STATE_COUNCILS, cleanRegNumber } from '@/lib/verification'
import { validateClinicName } from '@/lib/registrationGuards'
import { sendAdminNewRegistrationAlert } from '@/lib/email'

export const dynamic = 'force-dynamic'

const SPECIALIZATIONS = new Set([
  'General Dentist', 'Orthodontist', 'Implantologist', 'Endodontist', 'Periodontist',
  'Oral Surgeon', 'Pedodontist', 'Prosthodontist', 'Cosmetic Dentist',
])

function cap(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

export async function POST(request: NextRequest) {
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  // Who is asking: the app's Bearer token, or the website session.
  let email: string | null = null
  const fromApp = await appDentist(request, db)
  if (fromApp) email = fromApp.email
  else {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    email = user?.email?.toLowerCase() || null
  }
  if (!email) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const { data: rows } = await db.from('dentists')
    .select('id, name, slug, phone, account_type, student_course')
    .eq('email', email).order('created_at', { ascending: true }).limit(1)
  const me = rows?.[0] as { id: string; name: string; slug: string; phone: string | null; account_type: string; student_course: string | null } | undefined
  if (!me) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 })
  if (me.account_type !== 'student') return NextResponse.json({ error: 'Your profile is already a practising profile.' }, { status: 400 })

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const council = cap(body.council_state, 60)
  const regNumber = cleanRegNumber(body.mci_number)
  const clinicName = cap(body.clinic_name, 200)
  const citySlug = typeof body.city === 'string' ? body.city.trim() : ''
  const town = cap(body.town, 80)
  const specialization = cap(body.specialization, 60)

  if (!council || !(STATE_COUNCILS as readonly string[]).includes(council)) return NextResponse.json({ error: 'Pick your State Dental Council.' }, { status: 400 })
  if (regNumber.length < 2) return NextResponse.json({ error: 'Enter your registration number.' }, { status: 400 })
  if (!clinicName) return NextResponse.json({ error: 'Enter the clinic you practise at.' }, { status: 400 })
  const clinicErr = validateClinicName(clinicName)
  if (clinicErr) return NextResponse.json({ error: clinicErr }, { status: 400 })
  if (!specialization || !SPECIALIZATIONS.has(specialization)) return NextResponse.json({ error: 'Pick your specialization.' }, { status: 400 })

  const isKnownCity = Object.prototype.hasOwnProperty.call(CITY_CONFIGS, citySlug) && !(CITY_CONFIGS as Record<string, { catchAll?: boolean }>)[citySlug].catchAll
  if (!isKnownCity && citySlug !== 'other') return NextResponse.json({ error: 'Pick your city.' }, { status: 400 })
  if (!isKnownCity && !town) return NextResponse.json({ error: 'Type your town or district.' }, { status: 400 })
  const city: CitySlug = isKnownCity ? (citySlug as CitySlug) : CATCH_ALL_CITY
  const cfg = CITY_CONFIGS[city]

  const { error } = await db.from('dentists').update({
    account_type: 'dentist',
    city,
    sub_area: isKnownCity ? '' : town,
    clinic_name: clinicName,
    mci_number: regNumber,
    council_state: council,
    verify_requested_at: new Date().toISOString(),
    specialties: [specialization],
    qualifications: me.student_course === 'MDS' ? 'BDS, MDS' : 'BDS',
    experience_years: 0,
    is_active: true,
    // The 5-step clinic setup (photo, map, fees, hours) runs on the city
    // dashboard the first time they sign in there.
    onboarding_completed: false,
    trial_started_at: new Date().toISOString(),
    became_practising_at: new Date().toISOString(),
  }).eq('id', me.id)
  if (error) {
    console.error('[student/switch] update failed', me.id, error.message)
    return NextResponse.json({ error: 'Could not switch right now. Please try again.' }, { status: 500 })
  }

  await sendAdminNewRegistrationAlert({
    dentistName: me.name,
    clinicName: `${clinicName} (switched from student)`,
    city: isKnownCity ? cfg.cityName : `${town} (dentistin.in)`,
    area: isKnownCity ? '' : (town || ''),
    phone: me.phone || '',
    email,
    refNo: `SW-${Date.now().toString(36).toUpperCase()}`,
  }).catch(console.error)

  return NextResponse.json({
    success: true,
    slug: me.slug,
    city,
    domain: cfg.domain,
    clinicUrl: `https://${cfg.domain}/dentist/${me.slug}`,
    message: isKnownCity
      ? `You're now a practising dentist. Your clinic is listed on ${cfg.domain}. We'll check your registration number within a day.`
      : `You're now a practising dentist. Your clinic is listed on ${cfg.domain} under ${town}. We'll check your registration number within a day.`,
  })
}
