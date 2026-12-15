'use client'

// Enquiry report (enquiry tracker part 3, 15 Dec 2026). Owner and Co-Owner
// only (src/lib/staffRoles.ts). For one month of enquiries: how many booked,
// came in and started treatment, by source and by team member, the money
// each source brought in, why people were lost, and how long it takes from
// enquiry to first visit.
//
// "Earned" is the Worth of enquiries that started treatment. When a plan is
// accepted the database sets Worth to the plan total on its own, so this is
// the accepted plan value unless someone changed it by hand.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  LEAD_SOURCE_LABEL, LOST_REASON_LABEL, istDay, rupees,
  type LeadSource, type LeadStatus, type LostReason,
} from '@/lib/leads'
import { useLeadContext, assigneeName } from '../useLeadContext'

const D = '/for-dentists/dashboard'
const PAGE = 1000

type Row = {
  id: string; source: LeadSource; status: LeadStatus; assigned_to: string | null; created_at: string
  lost_reason: LostReason | null; expected_value: number | null
}
type Ev = { lead_id: string; kind: string; to_status: string | null; created_at: string }
type Stage = { total: number; booked: number; visited: number; converted: number; lost: number; earned: number }

const RANK: Record<LeadStatus, number> = { new: 0, contacted: 1, follow_up: 1, consult_booked: 2, visited: 3, converted: 4, lost: -1 }
const empty = (): Stage => ({ total: 0, booked: 0, visited: 0, converted: 0, lost: 0, earned: 0 })
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–')

function monthRange(m: string): { start: string; end: string } {
  const [y, mo] = m.split('-').map(Number)
  const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`
  return { start: new Date(`${m}-01T00:00:00+05:30`).toISOString(), end: new Date(`${next}-01T00:00:00+05:30`).toISOString() }
}

export default function LeadReportPage() {
  const { ctx, error: ctxError } = useLeadContext()
  const [month, setMonth] = useState(() => istDay(new Date()).slice(0, 7))
  const [rows, setRows] = useState<Row[]>([])
  const [events, setEvents] = useState<Ev[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ctx) return
    let cancelled = false
    ;(async () => {
      setLoading(true); setError(null)
      const supabase = createClient()
      const { start, end } = monthRange(month)
      const all: Row[] = []
      for (let from = 0; ; from += PAGE) {
        const { data, error: err } = await supabase.from('clinic_leads')
          .select('id, source, status, assigned_to, created_at, lost_reason, expected_value')
          .eq('dentist_id', ctx.dentistId).gte('created_at', start).lt('created_at', end)
          .order('created_at').range(from, from + PAGE - 1)
        if (err) { if (!cancelled) { setError(err.message); setLoading(false) } return }
        all.push(...((data ?? []) as Row[]))
        if (!data || data.length < PAGE) break
      }
      // Booked and visited are read from the history too, so an enquiry that
      // came in and was later lost still counts as having come in.
      const evs: Ev[] = []
      const ids = all.map(r => r.id)
      for (let i = 0; i < ids.length; i += 150) {
        for (let from = 0; ; from += PAGE) {
          const { data, error: err } = await supabase.from('clinic_lead_events')
            .select('lead_id, kind, to_status, created_at')
            .in('lead_id', ids.slice(i, i + 150))
            .in('kind', ['appointment_linked', 'visit_linked', 'status_change', 'converted'])
            .order('created_at').range(from, from + PAGE - 1)
          if (err) break
          evs.push(...((data ?? []) as Ev[]))
          if (!data || data.length < PAGE) break
        }
      }
      if (!cancelled) { setRows(all); setEvents(evs); setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [ctx, month])

  const report = useMemo(() => {
    const reached = new Map<string, { booked: boolean; visited: boolean; firstVisit: string | null }>()
    for (const e of events) {
      const r = reached.get(e.lead_id) ?? { booked: false, visited: false, firstVisit: null }
      const to = e.to_status as LeadStatus | null
      if (e.kind === 'appointment_linked' || (to && RANK[to] >= 2)) r.booked = true
      if (e.kind === 'visit_linked' || e.kind === 'converted' || (to && RANK[to] >= 3)) {
        r.visited = true; r.booked = true
        if (!r.firstVisit || e.created_at < r.firstVisit) r.firstVisit = e.created_at
      }
      reached.set(e.lead_id, r)
    }
    const all = empty()
    const bySource = new Map<string, Stage>()
    const byPerson = new Map<string, Stage>()
    const lost = new Map<string, number>()
    const days: number[] = []
    for (const l of rows) {
      const ev = reached.get(l.id)
      const booked = RANK[l.status] >= 2 || !!ev?.booked
      const visited = RANK[l.status] >= 3 || !!ev?.visited
      const converted = l.status === 'converted'
      const earned = converted ? Number(l.expected_value || 0) : 0
      if (!bySource.has(l.source)) bySource.set(l.source, empty())
      const pk = l.assigned_to ?? ''
      if (!byPerson.has(pk)) byPerson.set(pk, empty())
      for (const s of [all, bySource.get(l.source)!, byPerson.get(pk)!]) {
        s.total++
        if (booked) s.booked++
        if (visited) s.visited++
        if (converted) s.converted++
        if (l.status === 'lost') s.lost++
        s.earned += earned
      }
      if (l.status === 'lost' && l.lost_reason) lost.set(l.lost_reason, (lost.get(l.lost_reason) ?? 0) + 1)
      if (ev?.firstVisit) days.push((new Date(ev.firstVisit).getTime() - new Date(l.created_at).getTime()) / 86400000)
    }
    return { all, bySource, byPerson, lost, avgDays: days.length ? days.reduce((a, b) => a + b, 0) / days.length : null }
  }, [rows, events])

  if (ctxError) return <p style={{ padding: 24, color: '#991B1B' }}>{ctxError}</p>
  if (ctx && ctx.role !== null && ctx.role !== 'owner') {
    return <p style={{ padding: 24, color: '#475569' }}>Only the clinic owner can see this report.</p>
  }

  const th: React.CSSProperties = { textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#475569', padding: '6px 6px', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { textAlign: 'right', fontSize: 13, padding: '8px 6px', borderTop: '1px solid #EEF2F7', whiteSpace: 'nowrap' }
  const box: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 14 }
  const h2: React.CSSProperties = { fontSize: 15, fontWeight: 800, margin: '0 0 8px', color: '#0F172A' }

  const table = (title: string, entries: Array<[string, Stage]>) => (
    <div style={box}>
      <h2 style={h2}>{title}</h2>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: 'left' }}></th>
              <th style={th}>Enquiries</th><th style={th}>Booked</th><th style={th}>Came In</th>
              <th style={th}>Started</th><th style={th}>Lost</th><th style={th}>Started %</th><th style={th}>Earned</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([name, s]) => (
              <tr key={name}>
                <td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{name}</td>
                <td style={td}>{s.total}</td><td style={td}>{s.booked}</td><td style={td}>{s.visited}</td>
                <td style={td}>{s.converted}</td><td style={td}>{s.lost}</td>
                <td style={{ ...td, fontWeight: 700 }}>{pct(s.converted, s.total)}</td>
                <td style={td}>{s.earned ? rupees(s.earned) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )

  const a = report.all
  const sources = [...report.bySource.entries()].sort((x, y) => y[1].earned - x[1].earned || y[1].total - x[1].total)
    .map(([k, s]) => [LEAD_SOURCE_LABEL[k as LeadSource] ?? k, s] as [string, Stage])
  const people = ctx ? [...report.byPerson.entries()].sort((x, y) => y[1].total - x[1].total)
    .map(([k, s]) => [k ? assigneeName(ctx, k) : 'Not Given', s] as [string, Stage]) : []
  const lostList = [...report.lost.entries()].sort((x, y) => y[1] - x[1])

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', paddingBottom: 60, display: 'grid', gap: 12 }}>
      <Link href={`${D}/leads`} style={{ fontSize: 13, fontWeight: 700, color: '#1877F2', textDecoration: 'none' }}>← Enquiries</Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, margin: 0, color: '#0F172A' }}>Enquiry Report</h1>
          <p style={{ fontSize: 13, color: '#475569', margin: '2px 0 0' }}>Enquiries that came in during the month, and where each one got to</p>
        </div>
        <label style={{ fontSize: 13, color: '#475569', display: 'flex', alignItems: 'center', gap: 8 }}>
          Month
          <input type="month" value={month} max={istDay(new Date()).slice(0, 7)} onChange={e => e.target.value && setMonth(e.target.value)}
            style={{ minHeight: 40, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 10px', fontFamily: 'var(--font-body)', fontSize: 14 }} />
        </label>
      </div>

      {error && <p style={{ color: '#991B1B', fontSize: 14 }}>{error}</p>}
      {loading ? <p style={{ textAlign: 'center', color: '#475569', padding: 24 }}>Loading…</p> : a.total === 0 ? (
        <div style={{ ...box, textAlign: 'center', color: '#475569', fontSize: 14 }}>No enquiries this month.</div>
      ) : (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
          {[
            { v: String(a.total), l: 'Enquiries' },
            { v: String(a.booked), l: 'Booked a Consult' },
            { v: String(a.visited), l: 'Came In' },
            { v: String(a.converted), l: 'Started Treatment' },
            { v: pct(a.converted, a.total), l: 'Started %' },
            { v: a.earned ? rupees(a.earned) : '–', l: 'Earned' },
          ].map(x => (
            <div key={x.l} style={{ ...box, padding: 12 }}>
              <div style={{ fontFamily: 'var(--font-heading)', fontSize: 22, fontWeight: 800, color: '#0F172A' }}>{x.v}</div>
              <div style={{ fontSize: 12, color: '#475569' }}>{x.l}</div>
            </div>
          ))}
        </div>
        {report.avgDays !== null && (
          <p style={{ margin: 0, fontSize: 14, color: '#0F172A' }}>
            On average it took <b>{report.avgDays < 1 ? 'less than a day' : `${Math.round(report.avgDays)} day${Math.round(report.avgDays) === 1 ? '' : 's'}`}</b> from enquiry to first visit.
          </p>
        )}
        {table('By Source', sources)}
        {table('By Team Member', people)}
        <div style={box}>
          <h2 style={h2}>Why People Were Lost</h2>
          {lostList.length === 0 ? <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>No lost enquiries this month.</p> : (
            <div style={{ display: 'grid', gap: 8 }}>
              {lostList.map(([k, n]) => (
                <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ width: 160, fontSize: 13, fontWeight: 600 }}>{LOST_REASON_LABEL[k as LostReason] ?? k}</span>
                  <span style={{ flex: 1, height: 10, background: '#F1F5F9', borderRadius: 5, overflow: 'hidden' }}>
                    <span style={{ display: 'block', height: '100%', width: `${(n / Math.max(1, a.lost)) * 100}%`, background: '#EF8232' }} />
                  </span>
                  <span style={{ width: 28, textAlign: 'right', fontSize: 13, fontWeight: 700 }}>{n}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </>)}
    </div>
  )
}
