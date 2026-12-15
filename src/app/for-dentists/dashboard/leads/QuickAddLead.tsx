'use client'

// Quick Add: log an enquiry in under 15 seconds. Phone first: as soon as
// 10 digits are typed it checks for an existing patient and an open
// enquiry with that number and says so (families often share one phone, so
// it warns instead of blocking).

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  LEAD_SOURCES, LEAD_SOURCE_LABEL, QUICK_SOURCES, LEAD_STATUS_LABEL,
  leadPhone, followUpInDays, followUpOn, istDay, fmtDay,
  type Lead, type LeadSource,
} from '@/lib/leads'
import { ROLE_LABEL, isStaffRole } from '@/lib/staffRoles'
import { addLeadEvent } from './leadActions'
import type { LeadContext } from './useLeadContext'

const D = '/for-dentists/dashboard'
const LAST_SOURCE_KEY = 'dentistin.lastLeadSource'

type Match =
  | { kind: 'patient'; id: string; name: string | null }
  | { kind: 'lead'; id: string; name: string | null; status: Lead['status']; created_at: string }

const WHEN: Array<{ label: string; days: number | null }> = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: '3 Days', days: 3 },
  { label: '1 Week', days: 7 },
]

export default function QuickAddLead({ ctx, onClose, onSaved }: {
  ctx: LeadContext
  onClose: () => void
  onSaved: (lead: Lead) => void
}) {
  const [phoneRaw, setPhoneRaw] = useState('')
  const [name, setName] = useState('')
  const [source, setSource] = useState<LeadSource>(() => {
    if (typeof window === 'undefined') return 'phone_call'
    const v = window.localStorage.getItem(LAST_SOURCE_KEY)
    return (LEAD_SOURCES as readonly string[]).includes(v ?? '') ? (v as LeadSource) : 'phone_call'
  })
  const [moreSources, setMoreSources] = useState(false)
  const [interest, setInterest] = useState('')
  const [whenDays, setWhenDays] = useState<number | null>(1)
  const [pickDay, setPickDay] = useState('')
  const [assignTo, setAssignTo] = useState<string>(ctx.role === 'sales_executive' ? (ctx.myStaffId ?? '') : '')
  const [note, setNote] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const phone10 = leadPhone(phoneRaw)

  useEffect(() => {
    if (!phone10) { setMatches([]); return }
    let cancelled = false
    ;(async () => {
      const supabase = createClient()
      const [pt, ld] = await Promise.all([
        supabase.from('patients').select('id, name').eq('dentist_id', ctx.dentistId).ilike('phone', `%${phone10}`).limit(3),
        supabase.from('clinic_leads').select('id, name, status, created_at').eq('dentist_id', ctx.dentistId).eq('phone', phone10)
          .not('status', 'in', '(converted,lost)').is('erased_at', null).order('created_at', { ascending: false }).limit(3),
      ])
      if (cancelled) return
      const found: Match[] = []
      for (const p of (pt.data ?? []) as Array<{ id: string; name: string | null }>) {
        found.push({ kind: 'patient', id: p.id, name: p.name })
      }
      for (const l of (ld.data ?? []) as Array<{ id: string; name: string | null; status: Lead['status']; created_at: string }>) {
        found.push({ kind: 'lead', ...l })
      }
      setMatches(found)
    })()
    return () => { cancelled = true }
  }, [phone10, ctx.dentistId])

  async function save() {
    if (!phone10) { setError('Type a 10-digit mobile number.'); return }
    setSaving(true); setError(null)
    const supabase = createClient()
    const followUp = pickDay ? followUpOn(pickDay) : whenDays === null ? null : followUpInDays(whenDays)
    const t = ctx.treatments.find(x => x.name.toLowerCase() === interest.trim().toLowerCase())
    const { data, error: insErr } = await supabase
      .from('clinic_leads')
      .insert({
        dentist_id: ctx.dentistId,
        name: name.trim() || null,
        phone: phone10,
        phone_raw: phoneRaw.trim(),
        source,
        interest_text: interest.trim() || null,
        interest_treatment_id: t?.id ?? null,
        next_follow_up_at: followUp,
        assigned_to: assignTo || null,
        patient_id: matches.find(m => m.kind === 'patient')?.id ?? null,
        created_by_name: ctx.myName,
      })
      .select('*')
      .single()
    if (insErr || !data) {
      setSaving(false)
      setError(insErr?.message || 'Could not save. Please try again.')
      return
    }
    const lead = data as Lead
    await addLeadEvent(supabase, ctx, lead, { kind: 'created', note: note || null, to_status: 'new' })
    try { window.localStorage.setItem(LAST_SOURCE_KEY, source) } catch {}
    setSaving(false)
    onSaved(lead)
  }

  const sourceList: LeadSource[] = moreSources
    ? [...LEAD_SOURCES]
    : Array.from(new Set<LeadSource>([source, ...QUICK_SOURCES])).slice(0, 7)
  const pill = (on: boolean): React.CSSProperties => ({
    minHeight: 40, padding: '0 12px', borderRadius: 10, cursor: 'pointer',
    border: on ? '2px solid #1877F2' : '1px solid #CBD5E1', background: on ? '#F0F6FF' : '#fff',
    color: '#0F172A', fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 13,
  })
  const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 6 }
  const input: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 12,
    padding: '0 14px', fontSize: 15, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F172A', outline: 'none',
  }
  const canAssign = ctx.role !== 'sales_executive'

  return (
    <div onClick={() => !saving && onClose()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 1100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div role="dialog" aria-modal="true" aria-label="New Enquiry" onClick={e => e.stopPropagation()}
        style={{ background: '#fff', width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto', borderRadius: '20px 20px 0 0', padding: '10px 16px 20px', display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box' }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: '#CBD5E1', alignSelf: 'center' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-heading)', color: '#0F172A' }}>New Enquiry</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ minWidth: 44, minHeight: 44, border: 'none', background: 'none', fontSize: 22, color: '#475569', cursor: 'pointer' }}>✕</button>
        </div>

        <div>
          <label htmlFor="lead-phone" style={label}>Phone Number</label>
          <input id="lead-phone" type="tel" inputMode="tel" autoFocus value={phoneRaw} onChange={e => setPhoneRaw(e.target.value)}
            placeholder="10-digit mobile"
            style={{ ...input, minHeight: 52, fontSize: 20, fontWeight: 600, letterSpacing: '0.04em', border: '2px solid #1877F2' }} />
        </div>

        {matches.map(m => (
          <div key={`${m.kind}-${m.id}`} style={{ background: '#FDEEE3', borderRadius: 12, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, fontSize: 13, lineHeight: 1.4, color: '#7A3A0E' }}>
              {m.kind === 'patient'
                ? <><b style={{ color: '#0F172A' }}>Already A Patient:</b> {m.name || 'No name'}</>
                : <><b style={{ color: '#0F172A' }}>Open Enquiry:</b> {m.name || 'No name'}, {LEAD_STATUS_LABEL[m.status]}, {fmtDay(m.created_at)}</>}
            </div>
            <Link href={m.kind === 'patient' ? `${D}/patients/${m.id}` : `${D}/leads/${m.id}`}
              style={{ fontSize: 13, fontWeight: 700, color: '#1877F2', whiteSpace: 'nowrap', textDecoration: 'none' }}>
              {m.kind === 'patient' ? 'Open File' : 'Open Enquiry'}
            </Link>
          </div>
        ))}

        <div>
          <label htmlFor="lead-name" style={label}>Name (Optional)</label>
          <input id="lead-name" value={name} onChange={e => setName(e.target.value)} placeholder="Leave blank for a quick call log" style={input} />
        </div>

        <div>
          <span style={label}>Came From</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {sourceList.map(s => (
              <button key={s} type="button" onClick={() => setSource(s)} style={pill(source === s)}>{LEAD_SOURCE_LABEL[s]}</button>
            ))}
            {!moreSources && <button type="button" onClick={() => setMoreSources(true)} style={pill(false)}>More</button>}
          </div>
        </div>

        <div>
          <label htmlFor="lead-interest" style={label}>Interested In</label>
          <input id="lead-interest" list="lead-treatments" value={interest} onChange={e => setInterest(e.target.value)}
            placeholder="Implant, braces, tooth pain…" style={input} />
          <datalist id="lead-treatments">
            {ctx.treatments.map(t => <option key={t.id} value={t.name} />)}
          </datalist>
        </div>

        <div>
          <span style={label}>Call Back</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
            {WHEN.map(w => (
              <button key={w.label} type="button" onClick={() => { setWhenDays(w.days); setPickDay('') }}
                style={pill(!pickDay && whenDays === w.days)}>{w.label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <label htmlFor="lead-day" style={{ fontSize: 12, color: '#475569' }}>Or Pick A Date</label>
            <input id="lead-day" type="date" min={istDay(new Date())} value={pickDay} onChange={e => setPickDay(e.target.value)}
              style={{ ...input, width: 'auto', minHeight: 40, fontSize: 14 }} />
          </div>
        </div>

        {canAssign && ctx.team.length > 0 && (
          <div>
            <label htmlFor="lead-assign" style={label}>Give To</label>
            <select id="lead-assign" value={assignTo} onChange={e => setAssignTo(e.target.value)} style={input}>
              <option value="">Not Given Yet</option>
              {ctx.team.map(t => (
                <option key={t.id} value={t.id}>{t.name} · {isStaffRole(t.role) ? ROLE_LABEL[t.role] : t.role}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="lead-note" style={label}>Note (Optional)</label>
          <textarea id="lead-note" value={note} onChange={e => setNote(e.target.value)} rows={2}
            placeholder="What they asked about" style={{ ...input, padding: '10px 14px', minHeight: 64, resize: 'vertical' }} />
        </div>

        {error && <div role="alert" style={{ background: '#FEE2E2', color: '#991B1B', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{error}</div>}

        <button type="button" onClick={save} disabled={saving}
          style={{ minHeight: 52, border: 'none', borderRadius: 12, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 16, fontFamily: 'var(--font-body)', cursor: 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Saving…' : 'Save Enquiry'}
        </button>
      </div>
    </div>
  )
}
