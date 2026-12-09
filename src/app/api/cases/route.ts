// POST /api/cases — create a clinical case. The client sends the text
// fields + an array of {url, kind, display_order} previously uploaded
// via /api/cases/upload-photo. We insert the case row first, then bulk-
// insert the photos. Status defaults to 'pending'; we flip it to
// 'approved' on the spot if the dentist already has ≥3 approved cases
// (the "first three need admin review, then auto-approve" rule).

import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { SPECIALTIES } from '@/lib/dentalSpecialties'
import { ALL_MATERIALS } from '@/lib/dentalMaterials'
import { getCityBySlug } from '@/config/cities'
import { sendAdminNewCaseAlert } from '@/lib/email'
import { adminDb } from '@/lib/national'
import { cleanTagIds, saveTags } from '@/lib/tags'
import { checkCaseVideo, parseCaseVideo, saveCaseVideo, VIDEO_LINK_HELP } from '@/lib/caseVideo'

const SPECIALTY_SLUGS = new Set(SPECIALTIES.map(s => s.slug))
const ALLOWED_KINDS = new Set(['before', 'after', 'xray_before', 'xray_after'])
const MAX_PHOTOS = 12
const AUTO_APPROVE_THRESHOLD = 3

type IncomingPhoto = { url: string; kind: string; display_order?: number; caption?: string }

function cap(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

function intInRange(v: unknown, min: number, max: number): number | null {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? ''), 10)
  if (!Number.isFinite(n) || n < min || n > max) return null
  return n
}

// Only keep an enum-style value if it's one of the allowed labels.
function oneOf(v: unknown, allowed: readonly string[]): string | null {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? v : null
}

const GENDERS = ['Male', 'Female', 'Other'] as const
const SATISFACTIONS = ['Excellent', 'Good', 'Satisfactory', 'Requires follow-up'] as const

// The structured patient-template columns are added to `cases` out-of-band
// (Supabase SQL editor). Until that ALTER runs on the live DB, an insert
// that references them fails with 42703 / PGRST204. Detect that so we can
// retry without the template fields rather than 500 the whole submission.
function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  if (err.code === '42703' || err.code === 'PGRST204') return true
  return /could not find the .* column|column .* does not exist/i.test(err.message || '')
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: dentist } = await supabase
    .from('dentists')
    .select('id, is_active, is_verified, name, clinic_name, city, account_type')
    .eq('email', user.email).single()
  if (!dentist) return NextResponse.json({ error: 'Dentist profile not found' }, { status: 404 })
  if (!dentist.is_active) return NextResponse.json({ error: 'Account inactive — contact support' }, { status: 403 })

  let payload: any
  try { payload = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  // ── Validation ────────────────────────────────────────────────────────
  const title = cap(payload.title, 160)
  if (!title) return NextResponse.json({ error: 'Title required' }, { status: 400 })

  const specialty = typeof payload.specialty === 'string' ? payload.specialty.trim() : ''
  if (!SPECIALTY_SLUGS.has(specialty)) return NextResponse.json({ error: 'Unknown specialty' }, { status: 400 })

  const complexity = intInRange(payload.complexity, 1, 5) ?? 1
  const description = cap(payload.description, 5000)
  const clinicalNotes = cap(payload.clinical_notes, 5000)
  const isPrivateNotes = Boolean(payload.is_private_notes)
  const discussionEnabled = payload.discussion_enabled !== false
  const costMin = intInRange(payload.cost_min, 0, 10_000_000)
  const costMax = intInRange(payload.cost_max, 0, 10_000_000)
  const durationWeeks = intInRange(payload.duration_weeks, 0, 520)

  // Structured patient-case template (all optional server-side; the form
  // enforces diagnosis + treatment plan as required client-side).
  const patientAge = intInRange(payload.patient_age, 0, 130)
  const patientGender = oneOf(payload.patient_gender, GENDERS)
  const chiefComplaint = cap(payload.chief_complaint, 2000)
  const medicalHistory = cap(payload.medical_history, 2000)
  const diagnosis = cap(payload.diagnosis, 5000)
  const treatmentPlanDetail = cap(payload.treatment_plan_detail, 5000)
  const numSittings = intInRange(payload.num_sittings, 0, 999)
  const outcomeSummary = cap(payload.outcome_summary, 5000)
  const keyLearning = cap(payload.key_learning, 5000)
  const patientSatisfaction = oneOf(payload.patient_satisfaction, SATISFACTIONS)

  // Network v1: the question asked of other dentists + patient consent.
  // Consent is required: no case is published without it.
  const question = cap(payload.question, 300)
  if (payload.patient_consent !== true) {
    return NextResponse.json({ error: 'Please confirm the patient agreed to share these images and that no face, name or phone number is visible' }, { status: 400 })
  }

  // Materials — accept only entries that match the curated catalogue.
  const rawMaterials = Array.isArray(payload.materials) ? payload.materials : []
  const materials = rawMaterials
    .filter((m: unknown): m is string => typeof m === 'string')
    .map((m: string) => m.trim())
    .filter((m: string) => ALL_MATERIALS.has(m))
    .slice(0, 25)

  // Photos
  const rawPhotos: IncomingPhoto[] = Array.isArray(payload.photos) ? payload.photos : []
  if (rawPhotos.length === 0) return NextResponse.json({ error: 'At least one photo is required' }, { status: 400 })
  if (rawPhotos.length > MAX_PHOTOS) return NextResponse.json({ error: `Max ${MAX_PHOTOS} photos per case` }, { status: 400 })
  const photos = rawPhotos.map((p, i) => ({
    url: typeof p?.url === 'string' ? p.url.trim() : '',
    kind: typeof p?.kind === 'string' ? p.kind.trim() : '',
    caption: cap(p?.caption, 200),
    display_order: typeof p?.display_order === 'number' ? p.display_order : i,
  })).filter(p => p.url && ALLOWED_KINDS.has(p.kind))
  if (photos.length === 0) return NextResponse.json({ error: 'No valid photos' }, { status: 400 })

  // Video link (9 Dec 2026): optional YouTube / Instagram Reel link.
  const rawVideo = typeof payload.video_url === 'string' ? payload.video_url.trim() : ''
  const video = rawVideo ? parseCaseVideo(rawVideo) : null
  if (rawVideo && !video) return NextResponse.json({ error: VIDEO_LINK_HELP }, { status: 400 })
  if (video) {
    if (payload.video_consent !== true) {
      return NextResponse.json({ error: 'Please confirm no patient face, name or voice can be identified in the video, or that you have the patient\'s written consent' }, { status: 400 })
    }
    const check = await checkCaseVideo(video)
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })
  }

  // ── Auto-approve threshold check ─────────────────────────────────────
  const { count: approvedCount } = await supabase
    .from('cases')
    .select('id', { count: 'exact', head: true })
    .eq('dentist_id', dentist.id)
    .eq('status', 'approved')
  const initialStatus = (approvedCount ?? 0) >= AUTO_APPROVE_THRESHOLD ? 'approved' : 'pending'

  // ── Insert case + photos ─────────────────────────────────────────────
  const baseFields = {
    dentist_id: dentist.id,
    title,
    specialty,
    complexity,
    description,
    materials,
    cost_min: costMin,
    cost_max: costMax,
    duration_weeks: durationWeeks,
    clinical_notes: clinicalNotes,
    is_private_notes: isPrivateNotes,
    discussion_enabled: discussionEnabled,
    status: initialStatus,
  }
  const templateFields = {
    patient_age: patientAge,
    patient_gender: patientGender,
    chief_complaint: chiefComplaint,
    medical_history: medicalHistory,
    diagnosis,
    treatment_plan_detail: treatmentPlanDetail,
    num_sittings: numSittings,
    outcome_summary: outcomeSummary,
    key_learning: keyLearning,
    patient_satisfaction: patientSatisfaction,
  }

  const networkFields = { question, patient_consent: true }

  // Dental students (3 Dec 2026) must name the faculty member who guided
  // the treatment; it shows on the case as "Guided by".
  const isStudentPoster = (dentist as { account_type?: string }).account_type === 'student'
  const guidedBy = cap(payload.guided_by, 120)
  const guideDept = cap(payload.guide_department, 120)
  if (isStudentPoster && (!guidedBy || guidedBy.length < 3)) {
    return NextResponse.json({ error: 'Add the name of the faculty member who guided this treatment' }, { status: 400 })
  }
  if (isStudentPoster && !guideDept) {
    return NextResponse.json({ error: 'Add the department' }, { status: 400 })
  }
  const guideFields = guidedBy ? { guided_by: guidedBy, guide_department: guideDept } : {}

  const insertCase = (fields: Record<string, unknown>) =>
    supabase
      .from('cases')
      .insert(fields)
      .select('id, status')
      .single()

  let { data: caseRow, error: caseErr } = await insertCase({ ...baseFields, ...templateFields, ...networkFields, ...guideFields })
  // Migration window: if the network or template columns aren't on the
  // live DB yet, retry without them so the case still saves (that data is
  // dropped until the ALTER runs — see the SQL handed off separately).
  if (caseErr && isMissingColumnError(caseErr)) {
    ;({ data: caseRow, error: caseErr } = await insertCase({ ...baseFields, ...templateFields }))
  }
  if (caseErr && isMissingColumnError(caseErr)) {
    ;({ data: caseRow, error: caseErr } = await insertCase(baseFields))
  }
  if (caseErr || !caseRow) {
    return NextResponse.json({ error: `Could not save case: ${caseErr?.message ?? 'unknown'}` }, { status: 500 })
  }

  // case_photos insert — if it fails, the case row is left in place; the
  // dentist can re-upload from /cases/[id]/edit (not built in Phase 1a;
  // for now they'd need to contact support to clean up). The alternative
  // would be a true DB transaction which Supabase client doesn't expose
  // without an RPC.
  const { error: photoErr } = await supabase
    .from('case_photos')
    .insert(photos.map(p => ({ case_id: caseRow.id, url: p.url, kind: p.kind, caption: p.caption, display_order: p.display_order })))
  if (photoErr) {
    return NextResponse.json({ error: `Case saved but photos failed: ${photoErr.message}`, case_id: caseRow.id }, { status: 500 })
  }

  // Video link: its own update so a missing column (SQL not run yet)
  // never stops the case from saving.
  if (video) await saveCaseVideo(adminDb(), caseRow.id, video.url).catch(() => false)

  // WhatsApp drafts (v2) that fed this case: mark them used so the
  // "photos from WhatsApp" banner doesn't offer them again. Best-effort.
  const draftIds = Array.isArray(payload?.whatsapp_draft_ids)
    ? payload.whatsapp_draft_ids.filter((x: unknown) => typeof x === 'string').slice(0, 20)
    : []
  if (draftIds.length) {
    await adminDb().from('whatsapp_case_drafts').update({ used_at: new Date().toISOString(), case_id: caseRow.id })
      .in('id', draftIds).eq('dentist_id', dentist.id).then(() => {}, () => {})
  }

  // Saved draft (case_drafts) this case was published from: it's done now.
  const caseDraftId = typeof payload?.case_draft_id === 'string' ? payload.case_draft_id : null
  if (caseDraftId) {
    await adminDb().from('case_drafts').delete().eq('id', caseDraftId).eq('dentist_id', dentist.id).then(() => {}, () => {})
  }

  // Admin email alert — best-effort; never blocks the submission. Only for
  // cases that actually need review: once a dentist crosses the auto-approve
  // threshold their cases land as 'approved' and don't warrant a ping.
  if (caseRow.status === 'pending') {
    await sendAdminNewCaseAlert({
      dentistName: (dentist as any).name || 'Unknown dentist',
      clinicName: (dentist as any).clinic_name || '—',
      city: getCityBySlug((dentist as any).city).cityName,
      caseTitle: title,
      caseId: caseRow.id,
    }).catch(console.error)
  }

  // Tag Colleagues (9 Dec 2026): alerts go out after the reply is sent.
  const tagIds = cleanTagIds(payload?.tagged_ids, dentist.id)
  if (tagIds.length) {
    const caseId = caseRow.id as string
    after(() => saveTags({ taggerId: dentist.id, target: 'case', targetId: caseId, caseId, ids: tagIds }))
  }

  return NextResponse.json({ success: true, case_id: caseRow.id, status: caseRow.status })
}
