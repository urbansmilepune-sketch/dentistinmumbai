'use client'

// Who is using the enquiry tracker and what they need around it: the
// clinic (owner dentist) id, their role, their own name and clinic_staff id
// (for "Given To Me" and the history), the clinic team for the Given To
// picker, and the clinic's treatment names for "Interested In".

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveCurrentDentist } from '@/lib/currentDentist'
import type { StaffRole } from '@/lib/staffRoles'

export interface TeamMember { id: string; name: string; role: string }

export interface LeadContext {
  dentistId: string
  clinicName: string
  role: StaffRole | null          // null = the clinic owner dentist
  myStaffId: string | null
  myName: string
  team: TeamMember[]
  ownerName: string
  treatments: { id: string; name: string }[]
}

export function useLeadContext(): { ctx: LeadContext | null; error: string | null } {
  const [ctx, setCtx] = useState<LeadContext | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const supabase = createClient()
      const d = await resolveCurrentDentist<{ id: string; name: string | null; clinic_name: string | null }>(supabase, 'id, name, clinic_name')
      if (!d) { if (!cancelled) setError('Please sign in again.'); return }
      const role = d.__staffRole

      let myStaffId: string | null = null
      let myName = d.name || 'Doctor'
      if (role) {
        const { data: { user } } = await supabase.auth.getUser()
        const { data: mine } = await supabase
          .from('clinic_staff')
          .select('id, name')
          .ilike('email', user?.email ?? '')
          .eq('status', 'active')
          .limit(1)
          .maybeSingle()
        myStaffId = mine?.id ?? null
        myName = mine?.name || (user?.email ?? '').split('@')[0] || 'Team member'
      }

      const [teamRes, treatRes] = await Promise.all([
        fetch('/api/dentist/clinic-team', { cache: 'no-store' }).then(r => r.ok ? r.json() : { team: [] }).catch(() => ({ team: [] })),
        supabase.from('dentist_treatments').select('id, treatments(name)').eq('dentist_id', d.id),
      ])
      const treatments = ((treatRes.data ?? []) as Array<{ id: string; treatments: { name: string } | { name: string }[] | null }>)
        .map(t => ({ id: t.id, name: Array.isArray(t.treatments) ? t.treatments[0]?.name : t.treatments?.name }))
        .filter((t): t is { id: string; name: string } => !!t.name)
        .sort((a, b) => a.name.localeCompare(b.name))

      if (cancelled) return
      setCtx({
        dentistId: d.id,
        clinicName: d.clinic_name || d.name || 'our clinic',
        role,
        myStaffId,
        myName,
        team: (teamRes.team ?? []) as TeamMember[],
        ownerName: d.name || 'Owner',
        treatments,
      })
    })()
    return () => { cancelled = true }
  }, [])

  return { ctx, error }
}

/** Display name for an assigned_to value (null = not given to anyone yet). */
export function assigneeName(ctx: LeadContext, staffId: string | null): string {
  if (!staffId) return 'Not Given Yet'
  return ctx.team.find(t => t.id === staffId)?.name ?? 'Team member'
}
