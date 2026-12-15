// Enquiry tracker part 2 (15 Dec 2026): a website booking from someone who
// is not yet a patient of the clinic becomes an enquiry on its own, already
// at Consult Booked (spec Q3: yes, source website_booking), so the clinic
// sees what the website brings in.
//
// Moving existing enquiries forward (booked, visited, started treatment) is
// done by database triggers (supabase/migrations/20261215160000_enquiry_auto_link.sql),
// which also link this booking to an enquiry the clinic logged earlier. This
// helper only creates a new one, and only when no open enquiry has the number.
// It never throws: the booking has already been saved.
import type { SupabaseClient } from '@supabase/supabase-js'

export async function createWebsiteBookingLead(db: SupabaseClient, b: {
  dentistId: string
  name: string | null
  phone: string
  email: string | null
  patientId: string | null
  appointmentId: string
  locationId: string | null
  treatmentId: string | null
  treatmentName: string | null
}): Promise<void> {
  try {
    const phone10 = b.phone.replace(/\D/g, '').slice(-10)
    if (phone10.length !== 10) return
    const { data: open, error: findErr } = await db.from('clinic_leads').select('id')
      .eq('dentist_id', b.dentistId).eq('phone', phone10).is('erased_at', null)
      .not('status', 'in', '(converted,lost)').limit(1)
    if (findErr) { console.error('[leads] website lead lookup failed', findErr.message); return }
    if (open && open.length > 0) return

    // interest_treatment_id points at dentist_treatments, not treatments.
    let interestId: string | null = null
    if (b.treatmentId) {
      const { data: dt } = await db.from('dentist_treatments').select('id')
        .eq('dentist_id', b.dentistId).eq('treatment_id', b.treatmentId).limit(1).maybeSingle()
      interestId = (dt?.id as string | undefined) ?? null
    }

    const { data: lead, error } = await db.from('clinic_leads').insert({
      dentist_id: b.dentistId,
      location_id: b.locationId,
      name: b.name?.trim() || null,
      phone: phone10,
      phone_raw: b.phone,
      email: b.email,
      source: 'website_booking',
      interest_treatment_id: interestId,
      interest_text: interestId ? null : b.treatmentName,
      status: 'consult_booked',
      patient_id: b.patientId,
      appointment_id: b.appointmentId,
      created_by_name: 'Website Booking',
      created_by_user: null,
    }).select('id').single()
    if (error || !lead) { console.error('[leads] website lead insert failed', error?.message); return }

    const { error: evErr } = await db.from('clinic_lead_events').insert([
      { dentist_id: b.dentistId, lead_id: lead.id, kind: 'created', to_status: 'consult_booked', actor_name: 'Website Booking', source: 'auto', actor_user: null },
      { dentist_id: b.dentistId, lead_id: lead.id, kind: 'appointment_linked', actor_name: 'Website Booking', source: 'auto', actor_user: null },
    ])
    if (evErr) console.error('[leads] website lead history failed', evErr.message)
  } catch (err) {
    console.error('[leads] website lead threw', err)
  }
}
