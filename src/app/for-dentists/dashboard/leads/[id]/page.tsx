'use client'

// One enquiry: who, where they came from, where it stands, and every call
// and note, newest first. Mockup: https://claude.ai/artifact/X1vjBXxR2wg7sTmkY5hsZ2

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { whatsappLink } from '@/lib/phone'
import {
  CALL_OUTCOMES, CALL_OUTCOME_LABEL, LEAD_SOURCE_LABEL, LEAD_STATUSES, LEAD_STATUS_LABEL,
  LOST_REASONS, LOST_REASON_LABEL, fmtDay, fmtDayTime, followUpInDays, followUpOn, istDay, prettyPhone, rupees,
  type CallOutcome, type Lead, type LeadEvent, type LeadStatus, type LostReason,
} from '@/lib/leads'
import { ROLE_LABEL, isStaffRole } from '@/lib/staffRoles'
import { addLeadEvent, updateLead } from '../leadActions'
import { useLeadContext, assigneeName } from '../useLeadContext'

const D = '/for-dentists/dashboard'
type Sheet = null | 'call' | 'note' | 'followup' | 'lost' | 'worth' | 'erase'

const EVENT_TITLE: Record<LeadEvent['kind'], string> = {
  created: 'Enquiry Added', call: 'Call', whatsapp: 'WhatsApp Opened', note: 'Note', status_change: 'Status Changed',
  assigned: 'Given To', follow_up_set: 'Call Back Set', appointment_linked: 'Consultation Booked', visit_linked: 'Visited',
  converted: 'Started Treatment', lost: 'Marked Lost', reopened: 'Reopened', erased: 'Erased',
}

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { ctx, error: ctxError } = useLeadContext()
  const [lead, setLead] = useState<Lead | null>(null)
  const [events, setEvents] = useState<LeadEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [busy, setBusy] = useState(false)
  // Sheet fields
  const [outcome, setOutcome] = useState<CallOutcome>('answered')
  const [note, setNote] = useState('')
  const [nextDays, setNextDays] = useState<number | null>(null)
  const [pickDay, setPickDay] = useState('')
  const [lostReason, setLostReason] = useState<LostReason | ''>('')
  const [worth, setWorth] = useState('')

  const load = useCallback(async () => {
    const supabase = createClient()
    const [l, e] = await Promise.all([
      supabase.from('clinic_leads').select('*').eq('id', id).maybeSingle(),
      supabase.from('clinic_lead_events').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
    ])
    if (l.error) setError(l.error.message)
    else if (!l.data) setError('This enquiry was not found, or it is not given to you.')
    setLead((l.data as Lead) ?? null)
    setEvents((e.data ?? []) as LeadEvent[])
    setLoading(false)
  }, [id])

  useEffect(() => { void load() }, [load])

  function flash(msg: string) { setToast(msg); setTimeout(() => setToast(null), 3000) }
  function openSheet(s: Sheet) { setNote(''); setNextDays(null); setPickDay(''); setOutcome('answered'); setLostReason(''); setWorth(lead?.expected_value ? String(lead.expected_value) : ''); setSheet(s) }

  async function apply(patch: Partial<Lead>, ev?: Parameters<typeof updateLead>[4], okMsg?: string) {
    if (!ctx || !lead) return false
    setBusy(true)
    const supabase = createClient()
    const res = await updateLead(supabase, ctx, lead, patch, ev)
    setBusy(false)
    if (res.error && !res.lead) { flash(res.error); return false }
    if (res.lead) setLead(res.lead)
    if (res.error) flash(res.error); else if (okMsg) flash(okMsg)
    await load()
    return true
  }

  function chosenFollowUp(): string | null {
    if (pickDay) return followUpOn(pickDay)
    if (nextDays !== null) return followUpInDays(nextDays)
    return null
  }

  async function saveCall() {
    if (!lead) return
    const patch: Partial<Lead> = {}
    if (lead.status === 'new') patch.status = outcome === 'answered' ? 'contacted' : 'follow_up'
    const fu = chosenFollowUp()
    if (fu) patch.next_follow_up_at = fu
    if (outcome === 'wrong_number') patch.next_follow_up_at = null
    const ok = await apply(patch, { kind: 'call', call_outcome: outcome, note: note || (fu ? `Call back ${fmtDay(fu)}` : null) }, 'Call saved')
    if (ok) setSheet(null)
  }

  async function saveNote() {
    if (!ctx || !lead || !note.trim()) return
    setBusy(true)
    const err = await addLeadEvent(createClient(), ctx, lead, { kind: 'note', note })
    setBusy(false)
    if (err) { flash(err); return }
    setSheet(null); flash('Note saved'); await load()
  }

  async function saveFollowUp() {
    const fu = chosenFollowUp()
    if (!fu || !lead) return
    const patch: Partial<Lead> = { next_follow_up_at: fu }
    if (lead.status === 'new' || lead.status === 'contacted') patch.status = 'follow_up'
    const ok = await apply(patch, { kind: 'follow_up_set', note: note || `Call back ${fmtDay(fu)}` }, 'Call back set')
    if (ok) setSheet(null)
  }

  async function saveLost() {
    if (!lostReason) return
    const ok = await apply({ status: 'lost', lost_reason: lostReason, next_follow_up_at: null }, { kind: 'lost', note: [LOST_REASON_LABEL[lostReason], note.trim()].filter(Boolean).join(': ') }, 'Marked lost')
    if (ok) setSheet(null)
  }

  async function saveWorth() {
    const n = Number(worth.replace(/[^0-9.]/g, ''))
    const ok = await apply({ expected_value: worth.trim() && Number.isFinite(n) ? n : null }, { kind: 'note', note: worth.trim() ? `Worth set to ${rupees(n)}` : 'Worth cleared' })
    if (ok) setSheet(null)
  }

  // Erase on the person's request (owner or Co-Owner). The database wipes
  // name, phone, email and notes, keeps the counts, and logs the erasure.
  async function eraseLead() {
    if (!lead) return
    setBusy(true)
    const { data, error: err } = await createClient().rpc('erase_clinic_lead', { p_lead: lead.id, p_reason: note.trim() || null })
    setBusy(false)
    if (err || data !== true) { flash(err?.message || 'Only the clinic owner can erase an enquiry.'); return }
    setSheet(null)
    router.push(`${D}/leads`)
  }

  async function changeStatus(s: LeadStatus) {
    if (!lead || s === lead.status) return
    if (s === 'lost') { openSheet('lost'); return }
    await apply({ status: s, ...(s === 'converted' ? { next_follow_up_at: null } : {}) }, undefined, `Now ${LEAD_STATUS_LABEL[s]}`)
  }

  async function changeAssignee(staffId: string) {
    if (!ctx || !lead) return
    await apply({ assigned_to: staffId || null }, { kind: 'assigned', note: `Given to ${assigneeName(ctx, staffId || null)}` }, 'Saved')
  }

  async function logWhatsApp() {
    if (!ctx || !lead) return
    await addLeadEvent(createClient(), ctx, lead, { kind: 'whatsapp' })
    void load()
  }

  // Open the patient file: link one with this phone, or make one.
  async function openPatientFile() {
    if (!ctx || !lead) return
    if (lead.patient_id) { router.push(`${D}/patients/${lead.patient_id}`); return }
    setBusy(true)
    const supabase = createClient()
    const { data: existing } = await supabase.from('patients').select('id').eq('dentist_id', ctx.dentistId).ilike('phone', `%${lead.phone}`).limit(1).maybeSingle()
    let patientId = existing?.id as string | undefined
    if (!patientId) {
      const { data: created, error: err } = await supabase.from('patients')
        .insert({ dentist_id: ctx.dentistId, name: lead.name || 'New Patient', phone: lead.phone_raw || lead.phone, email: lead.email })
        .select('id').single()
      if (err || !created) { setBusy(false); flash(err?.message || 'Could not make the patient file'); return }
      patientId = created.id as string
    }
    await updateLead(supabase, ctx, lead, { patient_id: patientId }, { kind: 'note', note: existing ? 'Linked to the patient file' : 'Patient file made' })
    setBusy(false)
    router.push(`${D}/patients/${patientId}`)
  }

  if (ctxError) return <p style={{ padding: 24, color: '#991B1B' }}>{ctxError}</p>
  if (loading) return <p style={{ padding: 32, textAlign: 'center', color: '#475569' }}>Loading…</p>
  if (!lead || !ctx) {
    return (
      <div style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }}>
        <p style={{ color: '#991B1B', fontSize: 14 }}>{error || 'Not found.'}</p>
        <Link href={`${D}/leads`} style={{ color: '#1877F2', fontWeight: 700 }}>Back to Enquiries</Link>
      </div>
    )
  }

  if (lead.erased_at) {
    return (
      <div style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }}>
        <p style={{ color: '#475569', fontSize: 14 }}>This enquiry was erased on {fmtDay(lead.erased_at)} at the person&apos;s request.</p>
        <Link href={`${D}/leads`} style={{ color: '#1877F2', fontWeight: 700 }}>Back to Enquiries</Link>
      </div>
    )
  }

  const wa = whatsappLink(lead.phone, `Hello${lead.name ? ` ${lead.name}` : ''}, this is ${ctx.clinicName}. Thank you for your enquiry.`)
  const canAssign = ctx.role !== 'sales_executive'
  const canErase = ctx.role === null || ctx.role === 'owner'
  const box: React.CSSProperties = { background: '#F5F7FA', borderRadius: 10, padding: '8px 10px', minWidth: 0 }
  const small: React.CSSProperties = { fontSize: 11, color: '#475569', display: 'block' }
  const sel: React.CSSProperties = { width: '100%', minHeight: 32, border: 'none', background: 'transparent', fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-body)', color: '#0F172A', padding: 0 }
  const actBtn = (bg = '#fff', fg = '#0F172A'): React.CSSProperties => ({
    minHeight: 56, borderRadius: 12, border: '1px solid #E2E8F0', background: bg, color: fg, cursor: 'pointer',
    fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 12.5, lineHeight: 1.2, padding: 4,
    display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', textDecoration: 'none',
  })
  const pill = (on: boolean): React.CSSProperties => ({
    minHeight: 40, padding: '0 12px', borderRadius: 10, cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 13,
    border: on ? '2px solid #1877F2' : '1px solid #CBD5E1', background: on ? '#F0F6FF' : '#fff', color: '#0F172A',
  })
  const followUpPicker = (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>Call Back</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
        {[['Today', 0], ['Tomorrow', 1], ['3 Days', 3], ['1 Week', 7]].map(([lbl, d]) => (
          <button key={lbl} type="button" onClick={() => { setNextDays(d as number); setPickDay('') }} style={pill(!pickDay && nextDays === d)}>{lbl}</button>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
        <label htmlFor="fu-day" style={{ fontSize: 12, color: '#475569' }}>Or Pick A Date</label>
        <input id="fu-day" type="date" min={istDay(new Date())} value={pickDay} onChange={e => setPickDay(e.target.value)}
          style={{ minHeight: 40, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 10px', fontFamily: 'var(--font-body)' }} />
      </div>
    </div>
  )
  const noteBox = (ph: string) => (
    <textarea aria-label="Note" value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder={ph}
      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #CBD5E1', borderRadius: 12, padding: '10px 12px', fontSize: 15, fontFamily: 'var(--font-body)', resize: 'vertical' }} />
  )

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', paddingBottom: 40 }}>
      <Link href={`${D}/leads`} style={{ fontSize: 13, fontWeight: 700, color: '#1877F2', textDecoration: 'none' }}>← Enquiries</Link>

      <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 14, marginTop: 8 }}>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 20, margin: 0, color: '#0F172A' }}>{lead.name || prettyPhone(lead.phone)}</h1>
        <div style={{ fontSize: 13, color: '#475569', marginTop: 2 }}>
          {[prettyPhone(lead.phone), LEAD_SOURCE_LABEL[lead.source], `Enquired ${fmtDay(lead.created_at)}`, lead.interest_text].filter(Boolean).join(' · ')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 12 }}>
          <label style={box}>
            <span style={small}>Status</span>
            <select value={lead.status} onChange={e => changeStatus(e.target.value as LeadStatus)} disabled={busy} style={{ ...sel, color: '#0B5BC4' }}>
              {LEAD_STATUSES.map(s => <option key={s} value={s}>{LEAD_STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label style={box}>
            <span style={small}>Given To</span>
            {canAssign ? (
              <select value={lead.assigned_to ?? ''} onChange={e => changeAssignee(e.target.value)} disabled={busy} style={sel}>
                <option value="">Not Given Yet</option>
                {ctx.team.map(t => <option key={t.id} value={t.id}>{t.name} · {isStaffRole(t.role) ? ROLE_LABEL[t.role] : t.role}</option>)}
              </select>
            ) : <span style={{ fontSize: 13, fontWeight: 700 }}>{assigneeName(ctx, lead.assigned_to)}</span>}
          </label>
          <button type="button" onClick={() => openSheet('worth')} style={{ ...box, border: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
            <span style={small}>Worth</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>{lead.expected_value ? rupees(lead.expected_value) : 'Add'}</span>
          </button>
        </div>
        {lead.next_follow_up_at && lead.status !== 'converted' && lead.status !== 'lost' && (
          <div style={{ fontSize: 13, color: '#0F172A', marginTop: 10 }}>Next call: <b>{fmtDay(lead.next_follow_up_at)}</b></div>
        )}
        {lead.status === 'lost' && lead.lost_reason && (
          <div style={{ fontSize: 13, color: '#9A4A12', marginTop: 10 }}>Lost: {LOST_REASON_LABEL[lead.lost_reason]}</div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginTop: 12 }}>
        <a href={`tel:+91${lead.phone}`} style={actBtn('#1877F2', '#fff')}>Call</a>
        {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" onClick={logWhatsApp} style={actBtn()}>WhatsApp</a> : <span style={{ ...actBtn(), opacity: 0.5 }}>WhatsApp</span>}
        <button type="button" onClick={() => openSheet('call')} style={actBtn()}>Log Call</button>
        <button type="button" onClick={() => openSheet('note')} style={actBtn()}>Add Note</button>
        <button type="button" onClick={() => openSheet('followup')} style={actBtn()}>Call Back Date</button>
        <Link href={`${D}/appointments?new=1&name=${encodeURIComponent(lead.name ?? '')}&phone=${lead.phone}`} style={actBtn('#EF8232')}>Book Consult</Link>
        <button type="button" onClick={() => openSheet('lost')} disabled={lead.status === 'lost'} style={actBtn()}>Mark Lost</button>
        <button type="button" onClick={openPatientFile} disabled={busy} style={actBtn()}>Patient File</button>
      </div>

      <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 14, marginTop: 12 }}>
        <h2 style={{ fontSize: 15, fontWeight: 800, margin: '0 0 12px', color: '#0F172A' }}>History</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {events.length === 0 && <p style={{ fontSize: 13, color: '#475569', margin: 0 }}>Nothing yet.</p>}
          {events.map(ev => {
            const title = ev.kind === 'call' && ev.call_outcome ? `Call: ${CALL_OUTCOME_LABEL[ev.call_outcome]}`
              : ev.kind === 'status_change' && ev.to_status ? `Now ${LEAD_STATUS_LABEL[ev.to_status]}`
              : EVENT_TITLE[ev.kind]
            const dot = ev.kind === 'call' ? (ev.call_outcome === 'answered' ? '#1877F2' : '#EF8232')
              : ev.kind === 'created' ? '#0F172A' : ev.kind === 'lost' ? '#9A4A12' : '#94A3B8'
            return (
              <div key={ev.id} style={{ display: 'flex', gap: 10 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 5, background: dot, marginTop: 4, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>{title}{ev.source === 'auto' ? <span style={{ fontWeight: 500, color: '#475569' }}> · auto</span> : null}</div>
                  {ev.note && <div style={{ fontSize: 13, color: '#334155', marginTop: 2, lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>{ev.note}</div>}
                  <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{fmtDayTime(ev.created_at)}{ev.actor_name ? ` · ${ev.actor_name}` : ''}</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {canErase && (
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button type="button" onClick={() => openSheet('erase')}
            style={{ background: 'none', border: 'none', color: '#991B1B', fontSize: 13, fontWeight: 600, fontFamily: 'var(--font-body)', cursor: 'pointer', textDecoration: 'underline', minHeight: 40 }}>
            Erase This Enquiry
          </button>
        </div>
      )}

      {sheet && (
        <div onClick={() => !busy && setSheet(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}
            style={{ background: '#fff', width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', borderRadius: '20px 20px 0 0', padding: '14px 16px 20px', display: 'flex', flexDirection: 'column', gap: 12, boxSizing: 'border-box' }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0F172A' }}>
              {sheet === 'call' ? 'Log Call' : sheet === 'note' ? 'Add Note' : sheet === 'followup' ? 'Call Back Date' : sheet === 'lost' ? 'Mark Lost' : sheet === 'erase' ? 'Erase This Enquiry' : 'Treatment Worth'}
            </h2>

            {sheet === 'call' && <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {CALL_OUTCOMES.map(o => <button key={o} type="button" onClick={() => setOutcome(o)} style={pill(outcome === o)}>{CALL_OUTCOME_LABEL[o]}</button>)}
              </div>
              {noteBox('What did they say?')}
              {outcome !== 'wrong_number' && followUpPicker}
            </>}
            {sheet === 'note' && noteBox('Write a note')}
            {sheet === 'followup' && <>{followUpPicker}{noteBox('Note (optional)')}</>}
            {sheet === 'lost' && <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {LOST_REASONS.map(r => <button key={r} type="button" onClick={() => setLostReason(r)} style={pill(lostReason === r)}>{LOST_REASON_LABEL[r]}</button>)}
              </div>
              {noteBox('Anything else (optional)')}
            </>}
            {sheet === 'erase' && <>
              <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.5 }}>
                Use this when the person asks you to remove their details. Their name, phone number, email and every note are wiped for good. The enquiry still counts in your numbers, with no personal details. This cannot be undone.
              </p>
              {noteBox('Why (optional), e.g. asked on the phone')}
            </>}
            {sheet === 'worth' && (
              <label style={{ fontSize: 13, color: '#475569' }}>
                Expected treatment value in rupees
                <input inputMode="numeric" value={worth} onChange={e => setWorth(e.target.value)} placeholder="35000"
                  style={{ display: 'block', marginTop: 6, width: '100%', boxSizing: 'border-box', minHeight: 48, border: '1px solid #CBD5E1', borderRadius: 12, padding: '0 12px', fontSize: 17, fontFamily: 'var(--font-body)' }} />
              </label>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setSheet(null)} disabled={busy}
                style={{ flex: 1, minHeight: 48, borderRadius: 12, border: '1px solid #CBD5E1', background: '#fff', fontWeight: 700, fontSize: 15, fontFamily: 'var(--font-body)', cursor: 'pointer' }}>Cancel</button>
              <button type="button" disabled={busy || (sheet === 'note' && !note.trim()) || (sheet === 'lost' && !lostReason) || (sheet === 'followup' && !pickDay && nextDays === null)}
                onClick={sheet === 'call' ? saveCall : sheet === 'note' ? saveNote : sheet === 'followup' ? saveFollowUp : sheet === 'lost' ? saveLost : sheet === 'erase' ? eraseLead : saveWorth}
                style={{ flex: 2, minHeight: 48, borderRadius: 12, border: 'none', background: sheet === 'erase' ? '#991B1B' : '#1877F2', color: '#fff', fontWeight: 700, fontSize: 15, fontFamily: 'var(--font-body)', cursor: 'pointer', opacity: busy ? 0.7 : 1 }}>
                {busy ? 'Saving…' : sheet === 'erase' ? 'Erase For Good' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" style={{ position: 'fixed', bottom: 96, left: '50%', transform: 'translateX(-50%)', background: '#0F172A', color: '#fff', padding: '12px 20px', borderRadius: 10, fontSize: 14, fontWeight: 600, zIndex: 1200 }}>{toast}</div>
      )}
    </div>
  )
}
