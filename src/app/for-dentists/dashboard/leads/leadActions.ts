'use client'

// Writes for the enquiry tracker. Every change to an enquiry also adds a
// history row (clinic_lead_events) with who did it; history is never edited.
// All writes go through the signed-in person's own database access, so the
// role rules in 20261215130000_enquiry_tracker.sql apply.

import { createClient } from '@/lib/supabase/client'
import type { Lead, LeadEventKind, LeadStatus, CallOutcome } from '@/lib/leads'
import type { LeadContext } from './useLeadContext'

type Supa = ReturnType<typeof createClient>

export async function addLeadEvent(
  supabase: Supa,
  ctx: LeadContext,
  lead: Pick<Lead, 'id' | 'dentist_id'>,
  ev: { kind: LeadEventKind; note?: string | null; from_status?: LeadStatus | null; to_status?: LeadStatus | null; call_outcome?: CallOutcome | null },
): Promise<string | null> {
  const { error } = await supabase.from('clinic_lead_events').insert({
    dentist_id: lead.dentist_id,
    lead_id: lead.id,
    kind: ev.kind,
    note: ev.note?.trim() || null,
    from_status: ev.from_status ?? null,
    to_status: ev.to_status ?? null,
    call_outcome: ev.call_outcome ?? null,
    actor_name: ctx.myName,
  })
  return error ? error.message : null
}

/**
 * Update an enquiry and record what changed. A Patient Coordinator who acts
 * on an enquiry nobody has been given yet takes it, so it stays on their
 * list after it leaves "New".
 */
export async function updateLead(
  supabase: Supa,
  ctx: LeadContext,
  lead: Lead,
  patch: Partial<Lead>,
  ev?: { kind: LeadEventKind; note?: string | null; call_outcome?: CallOutcome | null },
): Promise<{ lead: Lead | null; error: string | null }> {
  const next: Partial<Lead> = { ...patch }
  if (ctx.role === 'sales_executive' && !lead.assigned_to && !('assigned_to' in patch)) {
    next.assigned_to = ctx.myStaffId
  }
  if (next.status && next.status !== lead.status) {
    if (next.status === 'converted') next.converted_at = new Date().toISOString()
    if (next.status === 'lost') next.lost_at = new Date().toISOString()
    if (lead.status === 'lost' && next.status !== 'lost') { next.lost_reason = null; next.lost_at = null }
  }

  const { data, error } = await supabase
    .from('clinic_leads')
    .update(next)
    .eq('id', lead.id)
    .select('*')
    .maybeSingle()
  if (error) return { lead: null, error: error.message }

  const statusChanged = next.status && next.status !== lead.status
  if (ev || statusChanged) {
    const kind: LeadEventKind = ev?.kind
      ?? (next.status === 'lost' ? 'lost'
        : next.status === 'converted' ? 'converted'
        : lead.status === 'lost' || lead.status === 'converted' ? 'reopened'
        : 'status_change')
    const evErr = await addLeadEvent(supabase, ctx, lead, {
      kind,
      note: ev?.note ?? null,
      call_outcome: ev?.call_outcome ?? null,
      from_status: statusChanged ? lead.status : null,
      to_status: statusChanged ? (next.status as LeadStatus) : null,
    })
    if (evErr) return { lead: (data as Lead) ?? null, error: `Saved, but the history line failed: ${evErr}` }
  }
  // A coordinator who just moved an enquiry out of their view gets null
  // back from the select; keep showing what they saved.
  return { lead: (data as Lead) ?? ({ ...lead, ...next } as Lead), error: null }
}
