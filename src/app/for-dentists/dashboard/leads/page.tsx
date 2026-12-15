'use client'

// Enquiries (15 Dec 2026, Phase 1a of the enquiry tracker). Every call,
// WhatsApp message, walk-in question or website booking from someone who
// is not yet a patient, with who must be called today.
// Mockup: https://claude.ai/artifact/X1vjBXxR2wg7sTmkY5hsZ2

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { whatsappLink } from '@/lib/phone'
import {
  LEAD_SOURCES, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, ageText, dueState, fmtDay, isOpen, prettyPhone,
  type Lead, type LeadSource,
} from '@/lib/leads'
import QuickAddLead from './QuickAddLead'
import { useLeadContext, assigneeName } from './useLeadContext'

const D = '/for-dentists/dashboard'
type Tab = 'today' | 'new' | 'open' | 'converted' | 'lost'

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'new', label: 'New' },
  { key: 'open', label: 'Open' },
  { key: 'converted', label: 'Started' },
  { key: 'lost', label: 'Lost' },
]

function inTab(l: Lead, tab: Tab): boolean {
  if (tab === 'today') { const s = dueState(l); return s === 'today' || s === 'overdue' }
  if (tab === 'new') return l.status === 'new'
  if (tab === 'open') return isOpen(l.status)
  return l.status === tab
}

export default function LeadsPage() {
  return <Suspense fallback={null}><LeadsInner /></Suspense>
}

function LeadsInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { ctx, error: ctxError } = useLeadContext()
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('today')
  const [query, setQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState<LeadSource | ''>('')
  const [mineOnly, setMineOnly] = useState(() => searchParams.get('mine') === '1')
  const [showAdd, setShowAdd] = useState(() => searchParams.get('new') === '1')

  const load = useCallback(async (dentistId: string) => {
    const supabase = createClient()
    // Page through: PostgREST returns at most 1000 rows a call.
    const all: Lead[] = []
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error: err } = await supabase
        .from('clinic_leads')
        .select('*')
        .eq('dentist_id', dentistId)
        .is('erased_at', null)
        .order('created_at', { ascending: false })
        .range(from, from + 999)
      if (err) {
        setError(err.code === '42P01' || /clinic_leads/.test(err.message)
          ? 'Enquiries are not switched on yet: the clinic_leads SQL has not been run.'
          : err.message)
        setLoading(false)
        return
      }
      all.push(...((data ?? []) as Lead[]))
      if (!data || data.length < 1000) break
    }
    setLeads(all)
    setLoading(false)
  }, [])

  useEffect(() => { if (ctx) void load(ctx.dentistId) }, [ctx, load])

  const counts = useMemo(() => Object.fromEntries(TABS.map(t => [t.key, leads.filter(l => inTab(l, t.key)).length])) as Record<Tab, number>, [leads])
  const dueToday = useMemo(() => leads.filter(l => dueState(l) === 'today').length, [leads])
  const overdue = useMemo(() => leads.filter(l => dueState(l) === 'overdue').length, [leads])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const qDigits = q.replace(/\D/g, '')
    const rows = leads.filter(l => inTab(l, tab)
      && (!sourceFilter || l.source === sourceFilter)
      && (!mineOnly || l.assigned_to === ctx?.myStaffId)
      && (!q || (l.name ?? '').toLowerCase().includes(q) || (l.interest_text ?? '').toLowerCase().includes(q) || (qDigits.length >= 3 && l.phone.includes(qDigits))))
    if (tab === 'today' || tab === 'open') {
      // Overdue first (oldest due first), then by call-back time.
      rows.sort((a, b) => (a.next_follow_up_at ?? '9999').localeCompare(b.next_follow_up_at ?? '9999'))
    }
    return rows
  }, [leads, tab, query, sourceFilter, mineOnly, ctx?.myStaffId])

  if (ctxError) return <p style={{ padding: 24, color: '#991B1B' }}>{ctxError}</p>

  const chip = (bg: string, fg: string): React.CSSProperties => ({ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: bg, color: fg, whiteSpace: 'nowrap' })
  const iconBtn: React.CSSProperties = { width: 44, height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', paddingBottom: 90 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 24, margin: 0, color: '#0F172A' }}>Enquiries</h1>
          <p style={{ fontSize: 13, color: '#475569', margin: '2px 0 0' }}>Calls, WhatsApp, walk-ins and website bookings from people who aren&apos;t patients yet</p>
        </div>
        {ctx && (ctx.role === null || ctx.role === 'owner') && (
          <Link href={`${D}/leads/report`} style={{ minHeight: 44, padding: '0 14px', borderRadius: 12, border: '1px solid #CBD5E1', background: '#fff', color: '#0F172A', fontWeight: 700, fontSize: 14, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
            Report
          </Link>
        )}
        <button type="button" onClick={() => setShowAdd(true)} disabled={!ctx}
          style={{ minHeight: 44, padding: '0 18px', border: 'none', borderRadius: 12, background: '#EF8232', color: '#0F172A', fontWeight: 800, fontSize: 15, fontFamily: 'var(--font-body)', cursor: 'pointer' }}>
          + New Enquiry
        </button>
      </div>

      {(dueToday > 0 || overdue > 0) && (
        <div style={{ background: '#0F172A', color: '#fff', borderRadius: 14, padding: '12px 14px', marginBottom: 12, fontSize: 14, lineHeight: 1.4 }}>
          <b style={{ fontSize: 15 }}>{dueToday} {dueToday === 1 ? 'Call' : 'Calls'} Due Today</b>
          {overdue > 0 && <span style={{ color: '#FDBA8C' }}> · {overdue} overdue</span>}
        </div>
      )}

      <div role="tablist" aria-label="Enquiry lists" style={{ display: 'flex', gap: 2, borderBottom: '1px solid #E2E8F0', marginBottom: 10, overflowX: 'auto' }}>
        {TABS.map(t => (
          <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            style={{ minHeight: 44, padding: '0 10px', border: 'none', background: 'none', cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700,
              color: tab === t.key ? '#1877F2' : '#475569', borderBottom: `2px solid ${tab === t.key ? '#1877F2' : 'transparent'}` }}>
            {t.label} <span style={{ fontWeight: 500, color: '#475569' }}>{counts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <input aria-label="Search by name or phone" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name or phone"
          style={{ flex: '1 1 180px', minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 14, fontFamily: 'var(--font-body)' }} />
        <select aria-label="Came from" value={sourceFilter} onChange={e => setSourceFilter(e.target.value as LeadSource | '')}
          style={{ minHeight: 44, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 10px', fontSize: 14, fontFamily: 'var(--font-body)', background: '#fff' }}>
          <option value="">All Sources</option>
          {LEAD_SOURCES.map(s => <option key={s} value={s}>{LEAD_SOURCE_LABEL[s]}</option>)}
        </select>
        {ctx?.myStaffId && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: '#0F172A', minHeight: 44 }}>
            <input type="checkbox" checked={mineOnly} onChange={e => setMineOnly(e.target.checked)} style={{ width: 18, height: 18, accentColor: '#1877F2' }} />
            Given To Me
          </label>
        )}
      </div>

      {error && <div role="alert" style={{ background: '#FEE2E2', color: '#991B1B', borderRadius: 12, padding: '12px 14px', fontSize: 14, marginBottom: 12 }}>{error}</div>}

      {loading ? (
        <p style={{ color: '#475569', padding: 32, textAlign: 'center' }}>Loading…</p>
      ) : shown.length === 0 && !error ? (
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 32, textAlign: 'center' }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 6px', color: '#0F172A' }}>
            {leads.length === 0 ? 'No Enquiries Yet' : tab === 'today' ? 'No Calls Due Today' : 'Nothing Here'}
          </h2>
          <p style={{ fontSize: 14, color: '#475569', margin: '0 auto 16px', maxWidth: 360, lineHeight: 1.5 }}>
            {leads.length === 0
              ? 'When someone calls or messages about treatment, add them here with a call-back date. Nobody gets forgotten.'
              : 'Try another tab or clear the search.'}
          </p>
          {leads.length === 0 && (
            <button type="button" onClick={() => setShowAdd(true)} style={{ minHeight: 44, padding: '0 18px', border: 'none', borderRadius: 12, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 14, fontFamily: 'var(--font-body)', cursor: 'pointer' }}>Add First Enquiry</button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {shown.map(l => {
            const due = dueState(l)
            const dueChip = due === 'overdue' ? chip('#FDEEE3', '#9A4A12')
              : due === 'today' ? chip('#E7F0FE', '#0B5BC4') : chip('#EEF2F6', '#334155')
            const dueText = due === 'overdue' ? `Overdue · ${fmtDay(l.next_follow_up_at)}`
              : due === 'today' ? 'Call Today' : l.next_follow_up_at && isOpen(l.status) ? `Call ${fmtDay(l.next_follow_up_at)}` : ''
            const wa = whatsappLink(l.phone, `Hello${l.name ? ` ${l.name}` : ''}, this is ${ctx?.clinicName ?? 'the clinic'}. Thank you for your enquiry.`)
            return (
              <div key={l.id} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 12 }}>
                <Link href={`${D}/leads/${l.id}`} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, textDecoration: 'none', color: '#0F172A' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{l.name || prettyPhone(l.phone)}</div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                      {[l.interest_text, ageText(l.created_at), ctx && l.assigned_to ? assigneeName(ctx, l.assigned_to) : null].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {dueText && <span style={dueChip}>{dueText}</span>}
                </Link>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
                  <span style={chip('#EEF2F6', '#334155')}>{LEAD_SOURCE_LABEL[l.source]}</span>
                  <span style={chip('#E7F0FE', '#0B5BC4')}>{LEAD_STATUS_LABEL[l.status]}</span>
                  <span style={{ flex: 1 }} />
                  <a href={`tel:+91${l.phone}`} aria-label={`Call ${l.name || prettyPhone(l.phone)}`} style={{ ...iconBtn, background: '#1877F2' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                  </a>
                  {wa && (
                    <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${l.name || prettyPhone(l.phone)}`} style={{ ...iconBtn, background: '#E9F8EF' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="2" aria-hidden="true"><path d="M21 12a9 9 0 01-13.5 7.8L3 21l1.2-4.5A9 9 0 1121 12z" /></svg>
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showAdd && ctx && (
        <QuickAddLead ctx={ctx}
          onClose={() => { setShowAdd(false); if (searchParams.get('new')) router.replace(`${D}/leads`) }}
          onSaved={lead => { setShowAdd(false); setLeads(prev => [lead, ...prev]); router.push(`${D}/leads/${lead.id}`) }} />
      )}
    </div>
  )
}
