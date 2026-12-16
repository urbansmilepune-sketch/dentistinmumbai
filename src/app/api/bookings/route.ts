// Required environment variables:
//   NEXT_PUBLIC_SUPABASE_URL       — Supabase project URL
//   SUPABASE_SERVICE_ROLE_KEY      — service-role key (server-only)
//   MSG91_AUTH_KEY                 — MSG91 auth key (see src/lib/sms.ts)
//   MSG91_SENDER_ID                — DLT-registered 6-char header (e.g. DNTPRM)
//   MSG91_TEMPLATE_ID_BOOKING_PATIENT, MSG91_TEMPLATE_ID_BOOKING_DENTIST
import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getCityBySlug } from '@/config/cities'
import {
  sendBookingRequestToPatient,
  sendBookingRequestToDentist,
  sendAdminAppointmentAlert,
} from '@/lib/email'
import { sendAppointmentWhatsApp } from '@/lib/whatsappSendLog'
import { sendBookingReceivedWhatsApp, sendNewAppointmentWhatsApp } from '@/lib/whatsapp'
import { isDemoEmail } from '@/lib/demo'
import { guardRequest } from '@/lib/apiGuards'
import { notifyClinic, shortName, whenLabel } from '@/lib/push'
import { createWebsiteBookingLead } from '@/lib/leadAuto'

function generateRef(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let ref = 'DIM'
  for (let i = 0; i < 6; i++) ref += chars[Math.floor(Math.random() * chars.length)]
  return ref
}

export async function POST(request: NextRequest) {
  // Every accepted booking fans out to two SMS sends plus emails, so a flood
  // costs real money and spams real dentists. The cap is deliberately loose:
  // Indian mobile carriers put huge numbers of patients behind shared CGNAT
  // addresses, and a clinic's own front desk books for walk-ins from one IP.
  // 20/hour stops a bot without ever reaching a plausible human.
  const limited = guardRequest(request, 'bookings', {
    max: 20,
    windowMs: 60 * 60 * 1000,
    message: 'Too many booking attempts from this connection. Please try again in a minute.',
  })
  if (limited) return limited

  try {
    const body = await request.json()
    const { dentist_id, patient_name, patient_phone, patient_email, appt_date, time_slot, treatment_id, notes, location_id } = body

    if (!dentist_id || !patient_name || !patient_phone || !appt_date || !time_slot) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Server-side checks the booking form already does, so a direct API call
    // (or an old cached page) can't store a junk row (launch test, 16 Dec 2026).
    if (typeof patient_name !== 'string' || !patient_name.trim() || patient_name.trim().length > 100) {
      return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 })
    }
    const phoneDigitsOnly = String(patient_phone).replace(/\D/g, '')
    if (phoneDigitsOnly.length < 10 || phoneDigitsOnly.length > 13) {
      return NextResponse.json({ error: 'Please enter a valid 10-digit phone number.' }, { status: 400 })
    }
    if (typeof appt_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(appt_date) || Number.isNaN(Date.parse(`${appt_date}T00:00:00Z`))) {
      return NextResponse.json({ error: 'Please pick a valid date.' }, { status: 400 })
    }
    // Today in India; a date before it can't be booked.
    const istToday = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10)
    if (appt_date < istToday) {
      return NextResponse.json({ error: 'That date has passed. Please pick today or a later day.' }, { status: 400 })
    }
    if (typeof time_slot !== 'string' || time_slot.length > 20) {
      return NextResponse.json({ error: 'Please pick a time.' }, { status: 400 })
    }

    // location_id is optional. When present, the clash check below scopes
    // to that single branch so two patients can hold 10 AM at two different
    // branches. When absent (single-branch dentist or legacy caller), the
    // historical dentist-wide clash check still runs.
    const normalizedLocationId: string | null = typeof location_id === 'string' && location_id.trim()
      ? location_id.trim()
      : null

    // Email is optional. We accept null/empty, but if the patient typed
    // something, run a basic shape check so we don't pollute the column with
    // obvious junk (the client already validates this, but the server is the
    // source of truth — direct API callers bypass the form).
    const normalizedEmail: string | null = typeof patient_email === 'string' && patient_email.trim()
      ? patient_email.trim()
      : null
    if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error('[bookings] missing supabase env vars', {
        has_url: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
        has_service_key: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      })
      return NextResponse.json({ error: 'Bookings backend not configured' }, { status: 500 })
    }

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

    // Demo-profile rejection — before any clash check / patient lookup so
    // we don't reveal slot availability for the demo dentist either. The
    // demo row exists so prospects can tour the dashboard; it must NOT
    // accumulate real patient bookings, even from someone who guessed
    // the public profile URL. Pair with the layout bypass in
    // /for-dentists/dashboard/layout.tsx that lets the demo log in
    // despite is_active = false.
    const { data: targetDentist } = await supabase
      .from('dentists')
      .select('email, is_active')
      .eq('id', dentist_id)
      .maybeSingle()
    // A removed / paused profile can still be reached from an old link or a
    // cached page; don't take a booking the clinic will never see.
    if (!targetDentist || targetDentist.is_active === false) {
      return NextResponse.json({ error: 'This clinic is not taking online bookings right now.' }, { status: 404 })
    }
    if (isDemoEmail(targetDentist?.email)) {
      return NextResponse.json(
        { error: 'This is a demo profile. Bookings are not available.' },
        { status: 403 },
      )
    }

    // Double-booking guard, two layers:
    //   1. This pre-check returns the friendly 409 most of the time.
    //   2. The partial unique index `appointments_slot_unique` (see
    //      20260527140000_appointments_slot_unique.sql) catches the race
    //      where two requests both pass the check and both try to insert —
    //      the loser surfaces 23505 and we map it to the same 409 below.
    let clashQuery = supabase
      .from('appointments')
      .select('id')
      .eq('dentist_id', dentist_id)
      .eq('appt_date', appt_date)
      .eq('time_slot', time_slot)
      .neq('status', 'cancelled')
    if (normalizedLocationId) clashQuery = clashQuery.eq('location_id', normalizedLocationId)
    const { data: clash, error: clashErr } = await clashQuery.maybeSingle()
    if (clashErr) {
      console.error('[bookings] clash check failed', {
        dentist_id, appt_date, time_slot,
        code: clashErr.code, message: clashErr.message, details: clashErr.details, hint: clashErr.hint,
      })
      return NextResponse.json({ error: 'Could not check slot availability' }, { status: 500 })
    }
    if (clash) {
      return NextResponse.json({ error: 'This slot is already booked. Please choose another time.' }, { status: 409 })
    }

    const reference_no = generateRef()

    const { data: dentist, error: dentistErr } = await supabase
      .from('dentists').select('name, phone, whatsapp, clinic_name, address, city, email').eq('id', dentist_id).single()
    if (dentistErr) {
      console.error('[bookings] dentist lookup failed', {
        dentist_id,
        code: dentistErr.code, message: dentistErr.message, details: dentistErr.details, hint: dentistErr.hint,
      })
      // Don't 500 the patient on a dentist lookup failure — the notify step
      // below already skips when `dentist` is null. But surface the issue
      // if it's a real error rather than just a missing row.
      if (dentistErr.code !== 'PGRST116') {
        return NextResponse.json({ error: 'Could not look up dentist' }, { status: 500 })
      }
    }

    let treatmentName = 'General Consultation'
    if (treatment_id) {
      // .maybeSingle() so a stale / mistyped treatment_id from the booking
      // widget produces a null row instead of a PGRST116 throw. The booking
      // itself doesn't depend on this name — it's only used in the dentist
      // SMS/email — so a missing treatment falls back to the default.
      const { data: treatment } = await supabase.from('treatments').select('name').eq('id', treatment_id).maybeSingle()
      if (treatment) treatmentName = treatment.name
    }

    // Find-or-create the patient record so the Patients tab in the dashboard
    // includes everyone who books with this dentist. Without this, online
    // bookings live only in appointments and the Patients tab reads empty
    // even when the clinic has dozens of patients on the books. Match by
    // dentist_id + phone-digit tail so "+91 98xxxx" and "98xxxx" resolve
    // to the same row. Service role bypasses RLS, so the insert can't be
    // refused by a missing policy.
    const phoneDigits = String(patient_phone || '').replace(/\D/g, '')
    let resolvedPatientId: string | null = null
    let wasExistingPatient = false
    if (phoneDigits.length >= 4) {
      const tail = phoneDigits.slice(-10)
      const { data: existingPatient } = await supabase
        .from('patients')
        .select('id')
        .eq('dentist_id', dentist_id)
        .ilike('phone', `%${tail}`)
        .limit(1)
        .maybeSingle()
      if (existingPatient?.id) {
        wasExistingPatient = true
        resolvedPatientId = existingPatient.id
      } else {
        const { data: createdPatient, error: createPatientErr } = await supabase
          .from('patients')
          .insert({
            dentist_id,
            name: patient_name,
            phone: patient_phone,
            email: normalizedEmail,
          })
          .select('id')
          .maybeSingle()
        if (createPatientErr) {
          // Don't fail the booking on a patient-row hiccup — the appointment
          // is the user-visible side of this request, and the dashboard's
          // phone-based lookup will still resolve buttons that key off
          // patient_phone. Log and continue.
          console.error('[bookings] patient auto-create failed', {
            dentist_id, phone: patient_phone,
            code: createPatientErr.code, message: createPatientErr.message,
          })
        } else if (createdPatient?.id) {
          resolvedPatientId = createdPatient.id
        }
      }
    }

    const insertPayload = {
      dentist_id,
      // Link to the patient row when we have one. The dashboard's Open
      // Patient File button keys off this column; pre-link makes it work
      // immediately without a phone-fallback lookup.
      patient_id: resolvedPatientId,
      patient_name,
      patient_phone,
      patient_email: normalizedEmail,
      appt_date,
      time_slot,
      treatment_id: treatment_id || null,
      notes: notes || null,
      location_id: normalizedLocationId,
      // CHECK constraint on appointments.status only allows pending, confirmed,
      // completed, cancelled, no_show. 'scheduled' was rejected, surfacing as
      // 23514 on every booking. New patient-booked rows start as 'pending'
      // until the dentist confirms in the dashboard.
      status: 'pending',
      reference_no,
    }

    const { data, error } = await supabase.from('appointments')
      .insert(insertPayload)
      .select('id, reference_no').single()

    if (error) {
      // Log the full Postgres-shaped error so the Vercel logs name the
      // failing column/constraint. The response stays generic: database
      // details must not reach the browser (security check, 5 Dec 2026).
      console.error('[bookings] insert failed', {
        code: error.code, message: error.message, details: error.details, hint: error.hint,
        payload_keys: Object.keys(insertPayload),
      })
      // 23505 from appointments_slot_unique = the race winner already grabbed
      // this slot. Match the friendly 409 the pre-check returns so the
      // patient sees a "pick another time" message instead of a generic 500.
      if (error.code === '23505') {
        return NextResponse.json({ error: 'This slot is already booked. Please choose another time.' }, { status: 409 })
      }
      return NextResponse.json({ error: 'Failed to create booking' }, { status: 500 })
    }

    // A booking from someone who is not yet a patient becomes an enquiry
    // (enquiry tracker, 15 Dec 2026). After the response; never blocks.
    if (!wasExistingPatient && data?.id) {
      const apptId = data.id as string
      after(() => createWebsiteBookingLead(supabase, {
        dentistId: dentist_id, name: patient_name ?? null, phone: String(patient_phone || ''),
        email: normalizedEmail ?? null, patientId: resolvedPatientId, appointmentId: apptId,
        locationId: normalizedLocationId ?? null, treatmentId: treatment_id || null,
        treatmentName: treatment_id ? treatmentName : null,
      }))
    }

    // Phone alert to the clinic (owner + reception) — runs after the
    // response, never blocks or fails the booking.
    after(() => notifyClinic(dentist_id, 'booking', {
      title: 'New booking request',
      body: `${shortName(patient_name)} · ${whenLabel(appt_date, time_slot)}. Tap to confirm.`,
      url: '/for-dentists/dashboard/appointments',
      tag: `booking-${data?.id ?? reference_no}`,
    }))

    // Admin email alert — best-effort. Fired here (right after the row is
    // committed) rather than inside the `if (dentist)` block below so the
    // admin is notified even if the dentist lookup came back empty. Falls
    // back to placeholders when dentist details are missing.
    try {
      const adminCity = getCityBySlug((dentist as any)?.city)
      const adminDate = new Date(appt_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      await sendAdminAppointmentAlert({
        patientName: patient_name,
        patientPhone: patient_phone,
        dentistName: dentist?.name || 'Unknown dentist',
        clinicName: dentist?.clinic_name || '—',
        city: adminCity.cityName,
        appointmentDate: adminDate,
        appointmentTime: time_slot,
        treatment: treatmentName,
      }).catch(console.error)
    } catch (err) {
      console.error('[bookings] admin appointment alert threw', err)
    }

    if (dentist) {
      const formattedDate = new Date(appt_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      const cityCfg = getCityBySlug((dentist as any).city)

      // Emails AWAITED (not fire-and-forget). On Vercel serverless the
      // function exits the moment the response is returned, terminating any
      // in-flight Resend fetch and silently dropping the email. The row is
      // already committed, so wrap each send in try/catch — a Resend hiccup
      // must not 500 the response. Adding ~500ms per call is the price of
      // making sure the patient and dentist actually get notified.
      const dentistName = dentist.name || 'the dentist'
      const clinicName = dentist.clinic_name || `${cityCfg.cityName} clinic`
      const clinicPhone = dentist.phone || dentist.whatsapp || null
      const citySlug = (dentist as any).city || undefined
      if (normalizedEmail) {
        try {
          const result = await sendBookingRequestToPatient({
            to_email: normalizedEmail,
            patient_name,
            dentist_name: dentistName,
            clinic_name: clinicName,
            clinic_phone: clinicPhone,
            appt_date,
            time_slot,
            reference_no,
            city: citySlug,
          })
          console.log('[bookings] patient ack email sent', {
            to: normalizedEmail, ref: reference_no,
            id: (result as any)?.data?.id, error: (result as any)?.error,
          })
        } catch (err: any) {
          console.error('[bookings] patient ack email threw', {
            to: normalizedEmail, ref: reference_no, message: err?.message,
          })
        }
      }
      if ((dentist as any).email) {
        try {
          const result = await sendBookingRequestToDentist({
            to_email: (dentist as any).email,
            dentist_name: dentistName,
            patient_name,
            patient_phone,
            appt_date,
            time_slot,
            treatment_name: treatmentName,
            reference_no,
            city: citySlug,
          })
          console.log('[bookings] dentist new-request email sent', {
            to: (dentist as any).email, ref: reference_no,
            id: (result as any)?.data?.id, error: (result as any)?.error,
          })
        } catch (err: any) {
          console.error('[bookings] dentist new-request email threw', {
            to: (dentist as any).email, ref: reference_no, message: err?.message,
          })
        }
      }

      // SMS via MSG91 — AWAITED for the same reason the emails are: on Vercel
      // serverless the function exits the instant the response returns, so a
      // fire-and-forget fetch gets terminated mid-flight and the SMS never
      // leaves. The DLT-approved templates (BOOKING_PATIENT, BOOKING_DENTIST)
      // take two vars: a label (clinic or patient name) and a single
      // "{date time}" string, so the date and slot are concatenated.
      const dateTime = `${formattedDate} ${time_slot}`

      // WhatsApp AND SMS to both patient (booking_received) and dentist
      // (new_appointment), plus the emails above (Ashish, 27 Nov 2026). Every
      // WhatsApp is saved in whatsapp_send_log and a failure emails admin
      // (src/lib/whatsappSendLog.ts). With WHATSAPP_ENABLED off only the SMS goes.
      const summary = `${patient_name} → ${dentistName} (${clinicName}), ${dateTime}`
      if (patient_phone) {
        await sendAppointmentWhatsApp({
          template: 'booking_received',
          recipient: 'patient',
          toPhone: patient_phone,
          appointmentId: data?.id ?? null,
          dentistId: dentist_id,
          summary,
          smsFallback: { templateEnv: 'MSG91_TEMPLATE_ID_BOOKING_PATIENT', phone: patient_phone, vars: [clinicName, dateTime] },
          send: () => sendBookingReceivedWhatsApp({ patientPhone: patient_phone, clinicName, apptDate: appt_date, timeSlot: time_slot }),
        })
      }
      const dentistWaPhone = dentist.whatsapp || dentist.phone
      const dentistSmsPhone = dentist.phone || dentist.whatsapp
      if (dentistWaPhone) {
        await sendAppointmentWhatsApp({
          template: 'new_appointment',
          recipient: 'dentist',
          toPhone: dentistWaPhone,
          appointmentId: data?.id ?? null,
          dentistId: dentist_id,
          summary,
          smsFallback: dentistSmsPhone
            ? { templateEnv: 'MSG91_TEMPLATE_ID_BOOKING_DENTIST', phone: dentistSmsPhone, vars: [patient_name, dateTime] }
            : null,
          send: () => sendNewAppointmentWhatsApp({ dentistPhone: dentistWaPhone, patientName: patient_name, apptDate: appt_date, timeSlot: time_slot }),
        })
      }
    }

    return NextResponse.json({ success: true, reference_no: data.reference_no, id: data.id })
  } catch (error: any) {
    console.error('[bookings] unexpected error', {
      name: error?.name, message: error?.message, stack: error?.stack,
      code: error?.code, details: error?.details, hint: error?.hint,
    })
    return NextResponse.json({ error: 'Failed to create booking' }, { status: 500 })
  }
}

