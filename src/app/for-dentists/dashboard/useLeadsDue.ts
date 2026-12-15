'use client'

// How many enquiry call-backs are due today or overdue, for the menu badge,
// header chip and Home card (enquiry tracker part 3, 15 Dec 2026). The
// database decides what each role may see, so a Patient Coordinator counts
// only their own and roles without enquiries get 0. Refreshes when the page
// changes so the number drops after a call is logged.
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { istDay } from '@/lib/leads'

export type LeadsDue = { today: number; overdue: number; total: number }
const ZERO: LeadsDue = { today: 0, overdue: 0, total: 0 }

export function useLeadsDue(enabled: boolean, refreshKey?: string): LeadsDue {
  const [due, setDue] = useState<LeadsDue>(ZERO)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const day = istDay(new Date())
    const start = new Date(`${day}T00:00:00+05:30`).toISOString()
    const end = new Date(`${day}T23:59:59.999+05:30`).toISOString()
    const supabase = createClient()
    const base = () => supabase.from('clinic_leads').select('id', { count: 'exact', head: true })
      .is('erased_at', null).not('status', 'in', '(converted,lost)')
    Promise.all([
      base().lt('next_follow_up_at', start),
      base().gte('next_follow_up_at', start).lte('next_follow_up_at', end),
    ]).then(([o, t]) => {
      if (cancelled || o.error || t.error) return
      const overdue = o.count ?? 0, today = t.count ?? 0
      setDue({ overdue, today, total: overdue + today })
    }, () => { /* table missing or offline: no badge */ })
    return () => { cancelled = true }
  }, [enabled, refreshKey])
  return due
}
