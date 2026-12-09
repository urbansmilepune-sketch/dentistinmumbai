'use client'

// Client form for /cases/new. Self-contained: handles text fields,
// photo uploads (sequential POSTs to /api/cases/upload-photo), and a
// single final POST to /api/cases that creates the case + photo rows
// transactionally on the server.
//
// The form follows a structured patient-case template:
//   Basics → Patient introduction → Pre-treatment photos →
//   Diagnosis & plan → Post-treatment photos → Dentist conclusion →
//   Materials → Logistics → Clinical notes.
// Patient privacy: we deliberately collect NO name/contact — only age,
// gender, and clinical context.

import { useEffect, useRef, useState } from 'react'
import VideoLinkField from '@/components/national/VideoLinkField'
import { parseCaseVideo, VIDEO_LINK_HELP } from '@/lib/caseVideo'
import { useRouter } from 'next/navigation'
import { SPECIALTIES } from '@/lib/dentalSpecialties'
import { MATERIAL_GROUPS } from '@/lib/dentalMaterials'
import AiHelper, { type Result as AiResult } from './AiHelper'
import type { CaseDraftData } from '@/lib/caseDraft'
import { shrinkImage } from '@/lib/shrinkImage'
import TagPicker from '@/components/national/tags/TagPicker'
import type { TaggedPerson } from '@/components/national/tags/useTagSearch'

type Kind = 'before' | 'after' | 'xray_before' | 'xray_after'

interface UploadedPhoto {
  url: string
  kind: Kind
  caption: string
}

const KIND_LABEL: Record<Kind, string> = {
  before: 'Before Treatment (Clinical Photos)',
  after: 'After Treatment (Clinical Photos)',
  xray_before: 'Pre-Treatment X-Ray / OPG',
  xray_after: 'Post-Treatment X-Ray / OPG',
}

const KIND_HINT: Record<Kind, string> = {
  before: 'Intraoral and smile photos (eyes covered if the face shows)',
  after: 'Intraoral and smile photos (eyes covered if the face shows)',
  xray_before: 'OPG, CBCT, periapical X-rays',
  xray_after: 'OPG, CBCT, periapical X-rays showing outcome',
}

// Per-kind caption placeholder — nudges dentists toward useful, specific
// captions rather than generic "photo 1" labels.
const KIND_CAPTION_PH: Record<Kind, string> = {
  before: 'Front view before treatment',
  after: 'Front view after treatment',
  xray_before: 'OPG showing bone loss in upper right',
  xray_after: 'OPG showing implants placed',
}

const MAX_PER_KIND = 4

// Kinds grouped into the two photo sections so the pre/post blocks and
// their upload-error scoping stay in sync.
const PRE_KINDS: Kind[]  = ['before', 'xray_before']
const POST_KINDS: Kind[] = ['after', 'xray_after']

const SATISFACTION_OPTIONS = ['Excellent', 'Good', 'Satisfactory', 'Requires follow-up']

export default function CaseForm({ dentistName, isVerified, isStudent = false, initialPhotos = [], initialNote = '', whatsappDraftIds = [], initialDraft, draftId: initialDraftId }: {
  dentistName: string
  isVerified: boolean
  /** Dental student: must name the faculty member who guided the case. */
  isStudent?: boolean
  /** Photos sent on WhatsApp (v2), pre-filled as clinical "before" photos. */
  initialPhotos?: string[]
  /** Text sent with the WhatsApp photos, pre-filled into the treatment notes. */
  initialNote?: string
  /** WhatsApp drafts to mark as used once this case is saved. */
  whatsappDraftIds?: string[]
  /** A saved draft being resumed (case_drafts.data). Consent is never saved. */
  initialDraft?: CaseDraftData
  draftId?: string
}) {
  const router = useRouter()
  const d = initialDraft

  // Basics
  const [title, setTitle]                       = useState(d?.title ?? '')
  const [specialty, setSpecialty]               = useState(d?.specialty ?? '')
  const [complexity, setComplexity]             = useState(d?.complexity ?? 3)
  const [description, setDescription]           = useState(d?.description ?? initialNote)
  const [question, setQuestion]                 = useState(d?.question ?? '')
  const [guidedBy, setGuidedBy]                 = useState('')
  const [guideDept, setGuideDept]               = useState('')
  const [consent, setConsent]                   = useState(false)
  const [tagged, setTagged]                     = useState<TaggedPerson[]>([])
  // Video link (9 Dec 2026): YouTube / Instagram Reel, optional.
  const [videoUrl, setVideoUrl]                 = useState(d?.videoUrl ?? '')
  const [videoConsent, setVideoConsent]         = useState(false)

  // Section 1 — Patient introduction (no name/contact for privacy)
  const [patientAge, setPatientAge]             = useState(d?.patientAge ?? '')
  const [patientGender, setPatientGender]       = useState(d?.patientGender ?? '')
  const [chiefComplaint, setChiefComplaint]     = useState(d?.chiefComplaint ?? '')
  const [medicalHistory, setMedicalHistory]     = useState(d?.medicalHistory ?? '')

  // Section 3 — Diagnosis & treatment plan
  const [diagnosis, setDiagnosis]                   = useState(d?.diagnosis ?? '')
  const [treatmentPlanDetail, setTreatmentPlanDetail] = useState(d?.treatmentPlanDetail ?? '')
  const [numSittings, setNumSittings]               = useState(d?.numSittings ?? '')

  // Section 5 — Dentist conclusion
  const [outcomeSummary, setOutcomeSummary]         = useState(d?.outcomeSummary ?? '')
  const [keyLearning, setKeyLearning]               = useState(d?.keyLearning ?? '')
  const [patientSatisfaction, setPatientSatisfaction] = useState(d?.patientSatisfaction ?? '')

  // Existing meta
  const [materials, setMaterials]               = useState<Set<string>>(new Set(d?.materials ?? []))
  const [costMin, setCostMin]                   = useState(d?.costMin ?? '')
  const [costMax, setCostMax]                   = useState(d?.costMax ?? '')
  const [durationWeeks, setDurationWeeks]       = useState(d?.durationWeeks ?? '')
  const [clinicalNotes, setClinicalNotes]       = useState(d?.clinicalNotes ?? '')
  const [isPrivateNotes, setIsPrivateNotes]     = useState(d?.isPrivateNotes ?? false)
  const [discussionEnabled, setDiscussionEnabled] = useState(d?.discussionEnabled ?? true)

  const [photos, setPhotos]                     = useState<UploadedPhoto[]>(d ? d.photos : initialPhotos.slice(0, MAX_PER_KIND * 2).map(url => ({ url, kind: 'before' as Kind, caption: '' })))
  // Upload errors are scoped to the kind that failed so the message shows
  // under the right photo section (pre vs post), never duplicated.
  const [uploadErr, setUploadErr]               = useState<{ kind: Kind; msg: string } | null>(null)
  const [uploading, setUploading]               = useState<Kind | null>(null)

  // Fields the AI drafted from WhatsApp photos + text, shown with an
  // "AI draft, please check" tag until the dentist edits them.
  const [aiFilled, setAiFilled]                 = useState<Set<string>>(new Set())
  const live = useRef({ title, specialty, question, description, chiefComplaint, diagnosis, treatmentPlanDetail, patientAge, patientGender, clinicalNotes })
  useEffect(() => {
    live.current = { title, specialty, question, description, chiefComplaint, diagnosis, treatmentPlanDetail, patientAge, patientGender, clinicalNotes }
  })

  // WhatsApp cases: put the AI draft into every field that is still empty
  // (or still holds the raw WhatsApp text). Never ticks consent or submits.
  function autoFill(r: AiResult): string[] {
    const v = live.current
    const filled: string[] = []
    const empty = (x: string) => !x.trim()
    const put = (key: string, has: boolean, apply: () => void) => { if (has) { apply(); filled.push(key) } }
    put('title', !!r.title && empty(v.title), () => setTitle(r.title))
    put('specialty', !!r.specialty && !v.specialty, () => setSpecialty(r.specialty))
    put('question', !!r.question && empty(v.question), () => setQuestion(r.question))
    const rawNote = initialNote.trim()
    put('summary', !!r.summary && (empty(v.description) || v.description.trim() === rawNote), () => {
      setDescription(r.summary)
      // Keep the dentist's own WhatsApp words, so nothing they sent is lost.
      if (rawNote && empty(v.clinicalNotes)) setClinicalNotes(`From WhatsApp: ${rawNote}`)
    })
    put('chiefComplaint', !!r.chief_complaint && empty(v.chiefComplaint), () => setChiefComplaint(r.chief_complaint!))
    put('diagnosis', !!r.diagnosis && empty(v.diagnosis), () => setDiagnosis(r.diagnosis!))
    put('treatmentPlan', !!r.treatment_plan && empty(v.treatmentPlanDetail), () => setTreatmentPlanDetail(r.treatment_plan!))
    put('patientAge', !!r.patient_age && empty(v.patientAge), () => setPatientAge(String(r.patient_age)))
    put('patientGender', !!r.patient_gender && !v.patientGender, () => setPatientGender(r.patient_gender!))
    if (r.complexity) { setComplexity(r.complexity); filled.push('complexity') }
    // WhatsApp photos all arrive as clinical "before" photos: move the ones
    // that look like X-rays to the X-ray section.
    setPhotos(prev => prev.map((p, i) => (r.photos[i]?.looks_like === 'xray' && p.kind === 'before' ? { ...p, kind: 'xray_before' } : p)))
    setAiFilled(new Set(filled))
    return filled
  }
  const edited = (key: string) => setAiFilled(prev => { if (!prev.has(key)) return prev; const n = new Set(prev); n.delete(key); return n })
  const aiTag = (key: string) => aiFilled.has(key)
    ? <span style={{ marginLeft: 8, padding: '1px 7px', borderRadius: 999, background: '#EDE9FE', color: '#6D28D9', fontSize: 10, fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>AI draft, please check</span>
    : null

  const [submitting, setSubmitting]             = useState(false)
  const [submitErr, setSubmitErr]               = useState('')

  // Save as draft: private, resumable from /cases/drafts. No required
  // fields and no consent, because nothing is published.
  const [draftId, setDraftId]                   = useState(initialDraftId ?? '')
  const [savingDraft, setSavingDraft]           = useState(false)
  const [draftMsg, setDraftMsg]                 = useState<{ ok: boolean; text: string } | null>(null)

  function draftData(): CaseDraftData {
    return {
      title, specialty, complexity, description, question,
      patientAge, patientGender, chiefComplaint, medicalHistory,
      diagnosis, treatmentPlanDetail, numSittings,
      outcomeSummary, keyLearning, patientSatisfaction,
      materials: Array.from(materials), costMin, costMax, durationWeeks,
      clinicalNotes, isPrivateNotes, discussionEnabled,
      photos: photos.map(p => ({ url: p.url, kind: p.kind, caption: p.caption })),
      videoUrl: videoUrl.trim(),
    }
  }

  async function saveDraft() {
    setDraftMsg(null)
    setSubmitErr('')
    setSavingDraft(true)
    try {
      const res = await fetch('/api/cases/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: draftId || undefined, data: draftData(), whatsapp_draft_ids: whatsappDraftIds }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.id) {
        setDraftMsg({ ok: false, text: data?.error || 'Could not save the draft right now' })
      } else {
        setDraftId(data.id)
        // Keep the URL on this draft so a refresh reopens it.
        window.history.replaceState(null, '', `/cases/new?draft=${data.id}`)
        setDraftMsg({ ok: true, text: 'Draft saved. Only you can see it. Find it any time under My drafts.' })
      }
    } catch {
      setDraftMsg({ ok: false, text: 'Network error — please try again.' })
    }
    setSavingDraft(false)
  }

  function toggleMaterial(m: string) {
    setMaterials(prev => {
      const next = new Set(prev)
      if (next.has(m)) next.delete(m); else next.add(m)
      return next
    })
  }

  // Several photos at once (1 Dec 2026): uploaded one after another, each
  // shrunk on the phone first. Stops at the per-kind limit.
  async function handleFiles(files: File[], kind: Kind) {
    setUploadErr(null)
    const room = MAX_PER_KIND - photos.filter(p => p.kind === kind).length
    if (room <= 0) {
      setUploadErr({ kind, msg: `Max ${MAX_PER_KIND} ${KIND_LABEL[kind].toLowerCase()} reached` })
      return
    }
    const take = files.slice(0, room)
    setUploading(kind)
    let failed = 0
    let lastErr = ''
    for (const original of take) {
      try {
        const file = await shrinkImage(original)
        const fd = new FormData()
        fd.append('file', file)
        fd.append('kind', kind)
        const res = await fetch('/api/cases/upload-photo', { method: 'POST', body: fd })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.url) { failed++; lastErr = data?.error || 'Upload failed' }
        else setPhotos(prev => [...prev, { url: data.url as string, kind, caption: '' }])
      } catch {
        failed++; lastErr = 'Network error — please try again.'
      }
    }
    setUploading(null)
    if (failed) setUploadErr({ kind, msg: failed === take.length ? lastErr : `${failed} of ${take.length} photos failed: ${lastErr}` })
    else if (files.length > take.length) setUploadErr({ kind, msg: `Only ${take.length} added: max ${MAX_PER_KIND} ${KIND_LABEL[kind].toLowerCase()}` })
  }

  function removePhoto(idx: number) {
    setPhotos(prev => prev.filter((_, i) => i !== idx))
  }

  function updateCaption(idx: number, caption: string) {
    setPhotos(prev => prev.map((p, i) => (i === idx ? { ...p, caption } : p)))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitErr('')
    if (!title.trim())              return setSubmitErr('Add a case title')
    if (!specialty)                 return setSubmitErr('Pick a specialty')
    if (!diagnosis.trim())          return setSubmitErr('Add a diagnosis')
    if (!treatmentPlanDetail.trim()) return setSubmitErr('Add a treatment plan')
    if (photos.length === 0)        return setSubmitErr('Upload at least one photo')
    if (isStudent && guidedBy.trim().length < 3) return setSubmitErr('Add the name of the faculty member who guided this treatment')
    if (isStudent && !guideDept.trim()) return setSubmitErr('Add the department')
    if (!consent)                   return setSubmitErr('Tick the patient consent box before submitting')
    if (videoUrl.trim() && !parseCaseVideo(videoUrl)) return setSubmitErr(VIDEO_LINK_HELP)
    if (videoUrl.trim() && !videoConsent) return setSubmitErr('Tick the video privacy box, or remove the video link')

    setSubmitting(true)
    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, specialty, complexity,
          question: question || null,
          ...(isStudent ? { guided_by: guidedBy.trim(), guide_department: guideDept.trim() } : {}),
          patient_consent: consent,
          description, clinical_notes: clinicalNotes,
          is_private_notes: isPrivateNotes,
          discussion_enabled: discussionEnabled,
          materials: Array.from(materials),
          cost_min: costMin ? Number(costMin) : null,
          cost_max: costMax ? Number(costMax) : null,
          duration_weeks: durationWeeks ? Number(durationWeeks) : null,
          // Structured patient-case template
          patient_age: patientAge ? Number(patientAge) : null,
          patient_gender: patientGender || null,
          chief_complaint: chiefComplaint || null,
          medical_history: medicalHistory || null,
          diagnosis,
          treatment_plan_detail: treatmentPlanDetail,
          num_sittings: numSittings ? Number(numSittings) : null,
          outcome_summary: outcomeSummary || null,
          key_learning: keyLearning || null,
          patient_satisfaction: patientSatisfaction || null,
          photos: photos.map((p, i) => ({ url: p.url, kind: p.kind, caption: p.caption, display_order: i })),
          whatsapp_draft_ids: whatsappDraftIds,
          case_draft_id: draftId || null,
          tagged_ids: tagged.map(p => p.id),
          ...(videoUrl.trim() ? { video_url: videoUrl.trim(), video_consent: videoConsent } : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        setSubmitErr(data?.error || 'Could not save right now')
        setSubmitting(false)
        return
      }
      if (data.status === 'approved') {
        router.push(`/cases/${data.case_id}`)
      } else {
        router.push('/cases/new/pending')
      }
    } catch {
      setSubmitErr('Network error — please try again.')
      setSubmitting(false)
    }
  }

  const sectionStyle: React.CSSProperties = {
    background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: '20px 22px', marginBottom: 18,
  }
  const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6 }
  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '11px 14px', minHeight: 44, fontSize: 14,
    borderRadius: 8, border: '1.5px solid #E2E8F0', background: '#fff', color: '#0F1923',
    fontFamily: 'var(--font-body)', outline: 'none', boxSizing: 'border-box',
  }
  const captionInputStyle: React.CSSProperties = {
    width: '100%', marginTop: 6, padding: '7px 10px', fontSize: 12,
    borderRadius: 6, border: '1px solid #E2E8F0', background: '#fff', color: '#0F1923',
    fontFamily: 'var(--font-body)', outline: 'none', boxSizing: 'border-box',
  }
  const sectionHeadingStyle: React.CSSProperties = {
    fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, marginBottom: 12, color: '#0F1923',
  }

  // One upload block for a single photo kind: label + subtitle + picker,
  // then the uploaded thumbnails each with an editable caption.
  const renderKindBlock = (kind: Kind) => {
    const here = photos.filter(p => p.kind === kind)
    return (
      <div key={kind} style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6, gap: 12 }}>
          <div>
            <label style={labelStyle}>{KIND_LABEL[kind]}</label>
            <p style={{ fontSize: 11, color: '#94A3B8' }}>{KIND_HINT[kind]} · max {MAX_PER_KIND}</p>
          </div>
          <PhotoPicker kind={kind} disabled={uploading !== null || here.length >= MAX_PER_KIND} uploading={uploading === kind} onFiles={handleFiles} />
        </div>
        {here.length > 0 && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {here.map(p => {
              const globalIdx = photos.indexOf(p)
              return (
                <div key={globalIdx} style={{ width: 150 }}>
                  <div style={{ position: 'relative', width: 150, height: 110, borderRadius: 8, overflow: 'hidden', border: '1px solid #E2E8F0' }}>
                    <img src={p.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <button type="button" onClick={() => removePhoto(globalIdx)}
                      style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: '50%', background: 'rgba(15,25,35,0.75)', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 12 }}
                      aria-label="Remove photo">✕</button>
                  </div>
                  <input
                    value={p.caption}
                    onChange={e => updateCaption(globalIdx, e.target.value)}
                    placeholder={KIND_CAPTION_PH[kind]}
                    maxLength={200}
                    aria-label={`Caption for ${KIND_LABEL[kind]} photo`}
                    style={captionInputStyle}
                  />
                  <select value={p.kind} aria-label="Move this photo to another section"
                    onChange={e => { const k = e.target.value as Kind; setPhotos(prev => prev.map((x, j) => (j === globalIdx ? { ...x, kind: k } : x))) }}
                    style={{ ...captionInputStyle, marginTop: 4, color: '#475569' }}>
                    {(Object.keys(KIND_LABEL) as Kind[]).map(k => <option key={k} value={k}>{k === p.kind ? 'Section: ' : 'Move to: '}{KIND_LABEL[k]}</option>)}
                  </select>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const uploadErrIn = (kinds: Kind[]) =>
    uploadErr && kinds.includes(uploadErr.kind)
      ? <div style={{ color: '#DC2626', fontSize: 13, marginTop: 6, fontWeight: 600 }}>{uploadErr.msg}</div>
      : null

  return (
    <form onSubmit={submit}>
      {!isVerified && (
        <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', color: '#92400E', borderRadius: 12, padding: '14px 18px', marginBottom: 18, fontSize: 13 }}>
          You can submit cases now, but they'll wait in moderation until your dentist profile is State Dental Council-verified. Posting as <strong>{dentistName}</strong>.
        </div>
      )}

      {/* Basics */}
      <section style={sectionStyle}>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="case-title">Case title{aiTag('title')}</label>
          <input id="case-title" required value={title} onChange={e => { setTitle(e.target.value); edited('title') }} placeholder="e.g. Full-mouth rehabilitation with All-on-4 implants" style={inputStyle} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
          <div>
            <label style={labelStyle} htmlFor="case-specialty">Specialty{aiTag('specialty')}</label>
            <select id="case-specialty" required value={specialty} onChange={e => { setSpecialty(e.target.value); edited('specialty') }} style={inputStyle}>
              <option value="">Select…</option>
              {SPECIALTIES.map(s => <option key={s.slug} value={s.slug}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle} htmlFor="case-complexity">Complexity (1 simple — 5 complex){aiTag('complexity')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, height: 44 }}>
              {[1, 2, 3, 4, 5].map(n => (
                <button
                  key={n} type="button" onClick={() => { setComplexity(n); edited('complexity') }}
                  aria-label={`${n} of 5 complexity`}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 24, lineHeight: 1, color: n <= complexity ? '#F59E0B' : '#CBD5E1', padding: 0 }}
                >★</button>
              ))}
              <span style={{ marginLeft: 8, fontSize: 13, color: '#64748B' }}>{complexity} / 5</span>
            </div>
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="case-question">Your question to other dentists (optional){aiTag('question')}</label>
          <input id="case-question" value={question} onChange={e => { setQuestion(e.target.value); edited('question') }} maxLength={300}
            placeholder="e.g. Would you load at 3 months or wait for 4?" style={inputStyle} />
          <p style={{ fontSize: 12, color: '#475569', marginTop: 6 }}>A clear question gets faster, better replies.</p>
        </div>

        {isStudent && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 14, marginBottom: 14 }}>
            <div>
              <label style={labelStyle} htmlFor="case-guide">Guided By <span style={{ color: '#DC2626' }}>*</span></label>
              <input id="case-guide" value={guidedBy} onChange={e => setGuidedBy(e.target.value)} maxLength={120}
                placeholder="e.g. Dr. Amit Deshmukh" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle} htmlFor="case-dept">Department <span style={{ color: '#DC2626' }}>*</span></label>
              <input id="case-dept" value={guideDept} onChange={e => setGuideDept(e.target.value)} maxLength={120}
                placeholder="e.g. Conservative Dentistry and Endodontics" style={inputStyle} />
            </div>
            <p style={{ gridColumn: '1 / -1', fontSize: 12, color: '#1877F2', background: '#EAF6FF', borderRadius: 8, padding: '8px 10px', margin: 0 }}>
              Students name the faculty member who supervised the treatment. It shows on the case as &ldquo;Guided by&rdquo;.
            </p>
          </div>
        )}

        <div>
          <label style={labelStyle} htmlFor="case-desc">Treatment description{aiTag('summary')}</label>
          <textarea id="case-desc" rows={5} value={description} onChange={e => { setDescription(e.target.value); edited('summary') }}
            placeholder="Walk through the chief complaint, diagnosis, the plan you chose, and how the treatment unfolded."
            style={{ ...inputStyle, minHeight: 110, resize: 'vertical' }} />
        </div>
      </section>

      {/* Section 1 — Patient introduction */}
      <section style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>👤 Patient Introduction</h2>
        <p style={{ fontSize: 12, color: '#64748B', marginBottom: 14 }}>All optional. For patient privacy, do not enter names or contact details.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
          <div>
            <label style={labelStyle} htmlFor="patient-age">Patient age{aiTag('patientAge')}</label>
            <input id="patient-age" inputMode="numeric" maxLength={3} placeholder="e.g. 42" value={patientAge}
              onChange={e => { setPatientAge(e.target.value.replace(/\D/g, '')); edited('patientAge') }} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle} htmlFor="patient-gender">Patient gender{aiTag('patientGender')}</label>
            <select id="patient-gender" value={patientGender} onChange={e => { setPatientGender(e.target.value); edited('patientGender') }} style={inputStyle}>
              <option value="">Select…</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="chief-complaint">Chief complaint{aiTag('chiefComplaint')}</label>
          <textarea id="chief-complaint" rows={3} value={chiefComplaint} onChange={e => { setChiefComplaint(e.target.value); edited('chiefComplaint') }}
            placeholder="What brought the patient in? e.g. Pain in lower left molar for 3 weeks"
            style={{ ...inputStyle, minHeight: 76, resize: 'vertical' }} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="medical-history">Medical History</label>
          <textarea id="medical-history" rows={3} value={medicalHistory} onChange={e => setMedicalHistory(e.target.value)}
            placeholder="Relevant medical conditions, medications, allergies. e.g. Diabetic, on Metformin"
            style={{ ...inputStyle, minHeight: 76, resize: 'vertical' }} />
        </div>
      </section>

      {/* Section 2 — Pre-treatment photos */}
      <section style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>Pre-Treatment Photos</h2>
        {/* Privacy reminder (1 Dec 2026, case-photo-privacy mockup). */}
        <div style={{ background: '#FEF3C7', color: '#78350F', borderRadius: 10, padding: '10px 12px', fontSize: 13, fontWeight: 600, lineHeight: 1.5, marginBottom: 14 }}>
          Keep patients unidentifiable: crop to the mouth or teeth, cover the eyes, and hide names or IDs on X-rays.
        </div>
        {PRE_KINDS.map(renderKindBlock)}
        {uploadErrIn(PRE_KINDS)}
      </section>

      <AiHelper
        photos={photos.map(p => ({ url: p.url, kind: p.kind }))}
        notes={[title && `Title: ${title}`, chiefComplaint && `Chief complaint: ${chiefComplaint}`, diagnosis && `Diagnosis: ${diagnosis}`, treatmentPlanDetail && `Plan: ${treatmentPlanDetail}`, description && `Notes: ${description}`].filter(Boolean).join('\n')}
        onReplaceUrl={(i, url) => setPhotos(prev => prev.map((p, j) => (j === i ? { ...p, url } : p)))}
        onUseTitle={setTitle}
        onUseSummary={v => setDescription(prev => (prev.trim() ? `${prev.trim()}\n\n${v}` : v))}
        onUseSpecialty={setSpecialty}
        onUseQuestion={setQuestion}
        autoRun={initialPhotos.length > 0 && !d}
        onAutoFill={autoFill}
      />

      {/* Section 3 — Diagnosis & treatment plan */}
      <section style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>🔬 Diagnosis &amp; Treatment Plan</h2>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="diagnosis">Diagnosis <span style={{ color: '#DC2626' }}>*</span>{aiTag('diagnosis')}</label>
          <textarea id="diagnosis" required rows={3} value={diagnosis} onChange={e => { setDiagnosis(e.target.value); edited('diagnosis') }}
            placeholder="e.g. Chronic periodontitis Grade III, missing 36, 37. Adequate bone for implant placement."
            style={{ ...inputStyle, minHeight: 88, resize: 'vertical' }} />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="treatment-plan">Treatment plan <span style={{ color: '#DC2626' }}>*</span>{aiTag('treatmentPlan')}</label>
          <textarea id="treatment-plan" required rows={4} value={treatmentPlanDetail} onChange={e => { setTreatmentPlanDetail(e.target.value); edited('treatmentPlan') }}
            placeholder="e.g. Phase 1: Scaling and root planing. Phase 2: Implant placement 36, 37. Phase 3: Crown placement after osseointegration (3 months)"
            style={{ ...inputStyle, minHeight: 110, resize: 'vertical' }} />
        </div>
        <div style={{ maxWidth: 220 }}>
          <label style={labelStyle} htmlFor="num-sittings">Number of Sittings</label>
          <input id="num-sittings" inputMode="numeric" maxLength={3} placeholder="e.g. 4" value={numSittings}
            onChange={e => setNumSittings(e.target.value.replace(/\D/g, ''))} style={inputStyle} />
        </div>
      </section>

      {/* Section 4 — Post-treatment photos */}
      <section style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>Post-Treatment Photos</h2>
        {POST_KINDS.map(renderKindBlock)}
        {uploadErrIn(POST_KINDS)}
      </section>

      {/* Video link (9 Dec 2026): optional YouTube / Instagram Reel */}
      <section style={{ ...sectionStyle, border: videoUrl.trim() ? '1.5px solid #1877F2' : sectionStyle.border }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <h2 style={{ ...sectionHeadingStyle, marginBottom: 0, flex: 1 }}>Add a Video Link</h2>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#0F172A', background: '#F1F5F9', padding: '3px 8px', borderRadius: 999 }}>Optional</span>
        </div>
        <VideoLinkField value={videoUrl} onChange={setVideoUrl} consent={videoConsent} onConsent={setVideoConsent} />
      </section>

      {/* Section 5 — Dentist conclusion */}
      <section style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>✅ Dentist Conclusion</h2>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="outcome-summary">Outcome Summary</label>
          <textarea id="outcome-summary" rows={3} value={outcomeSummary} onChange={e => setOutcomeSummary(e.target.value)}
            placeholder="e.g. Patient reports complete pain relief. Implants osseointegrated successfully. Patient highly satisfied with aesthetic outcome."
            style={{ ...inputStyle, minHeight: 88, resize: 'vertical' }} />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle} htmlFor="key-learning">Key Learning</label>
          <textarea id="key-learning" rows={3} value={keyLearning} onChange={e => setKeyLearning(e.target.value)}
            placeholder="What would you do differently? Any tips for peers?"
            style={{ ...inputStyle, minHeight: 76, resize: 'vertical' }} />
        </div>
        <div style={{ maxWidth: 260 }}>
          <label style={labelStyle} htmlFor="patient-satisfaction">Patient Satisfaction</label>
          <select id="patient-satisfaction" value={patientSatisfaction} onChange={e => setPatientSatisfaction(e.target.value)} style={inputStyle}>
            <option value="">Select…</option>
            {SATISFACTION_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      </section>

      {/* Materials */}
      <section style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>Materials Used</h2>
        <p style={{ fontSize: 12, color: '#64748B', marginBottom: 12 }}>Tap any that apply. Selected: {materials.size}</p>
        {MATERIAL_GROUPS.map(g => (
          <div key={g.label} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6 }}>{g.label}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {g.items.map(item => {
                const active = materials.has(item)
                return (
                  <button key={item} type="button" onClick={() => toggleMaterial(item)}
                    style={{ padding: '6px 12px', minHeight: 32, borderRadius: 999, fontSize: 12, fontWeight: 600, background: active ? '#1D4ED8' : '#fff', color: active ? '#fff' : '#475569', border: `1px solid ${active ? '#1D4ED8' : '#E2E8F0'}`, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                    {item}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>

      {/* Logistics */}
      <section style={sectionStyle}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          <div>
            <label style={labelStyle} htmlFor="cost-min">Cost Range (₹)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input id="cost-min" inputMode="numeric" placeholder="Min" value={costMin} onChange={e => setCostMin(e.target.value.replace(/\D/g, ''))} style={inputStyle} />
              <span style={{ color: '#94A3B8' }}>–</span>
              <input inputMode="numeric" placeholder="Max" value={costMax} onChange={e => setCostMax(e.target.value.replace(/\D/g, ''))} style={inputStyle} />
            </div>
          </div>
          <div>
            <label style={labelStyle} htmlFor="duration">Duration (Weeks)</label>
            <input id="duration" inputMode="numeric" placeholder="e.g. 16" value={durationWeeks} onChange={e => setDurationWeeks(e.target.value.replace(/\D/g, ''))} style={inputStyle} />
          </div>
        </div>
      </section>

      {/* Clinical notes */}
      <section style={sectionStyle}>
        <label style={labelStyle} htmlFor="notes">Clinical Notes</label>
        <textarea id="notes" rows={4} value={clinicalNotes} onChange={e => setClinicalNotes(e.target.value)}
          placeholder="Technical details for peers — torque values, occlusal scheme, complications, etc."
          style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }} />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, color: '#475569' }}>
          <input type="checkbox" checked={isPrivateNotes} onChange={e => setIsPrivateNotes(e.target.checked)} />
          Keep clinical notes private (only I can see them)
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 13, color: '#475569', marginLeft: 18 }}>
          <input type="checkbox" checked={discussionEnabled} onChange={e => setDiscussionEnabled(e.target.checked)} />
          Allow Other Verified Dentists to Reply
        </label>
      </section>

      {/* Tag Colleagues (9 Dec 2026): who treated or planned it with you. */}
      <section style={sectionStyle}>
        <TagPicker people={tagged} onPeople={setTagged} />
      </section>

      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 14, borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: 14, lineHeight: 1.5, color: '#065F46', marginBottom: 14 }}>
        <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }} />
        <span>The patient agreed to share these images for teaching (a parent agreed, for a child), and no face, name or phone number is visible in any photo or X-ray.</span>
      </label>

      {submitErr && <div style={{ color: '#DC2626', fontSize: 13, marginBottom: 12, fontWeight: 600 }}>{submitErr}</div>}
      {draftMsg && (
        <div style={{ color: draftMsg.ok ? '#065F46' : '#DC2626', fontSize: 13, marginBottom: 12, fontWeight: 600 }}>
          {draftMsg.text}{draftMsg.ok && <> <a href="/cases/drafts" style={{ color: '#1D4ED8' }}>My Drafts</a></>}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" onClick={saveDraft} disabled={savingDraft || submitting}
          style={{ padding: '13px 22px', minHeight: 48, background: '#fff', color: '#1D4ED8', border: '1.5px solid #BFDBFE', borderRadius: 10, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, cursor: savingDraft ? 'wait' : 'pointer' }}>
          {savingDraft ? 'Saving…' : 'Save Draft'}
        </button>
        <button type="submit" disabled={submitting}
          style={{ padding: '13px 22px', minHeight: 48, background: submitting ? '#93C5FD' : '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, cursor: submitting ? 'wait' : 'pointer' }}>
          {submitting ? 'Submitting…' : 'Submit Case'}
        </button>
      </div>
    </form>
  )
}

function PhotoPicker({ kind, disabled, uploading, onFiles }: { kind: Kind; disabled: boolean; uploading: boolean; onFiles: (files: File[], kind: Kind) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => ref.current?.click()}
        style={{ padding: '7px 12px', minHeight: 34, borderRadius: 8, background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', fontSize: 12, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)' }}>
        {uploading ? 'Uploading…' : '+ Upload'}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={e => {
          const list = Array.from(e.target.files || [])
          if (list.length) onFiles(list, kind)
          if (ref.current) ref.current.value = ''
        }}
      />
    </>
  )
}
