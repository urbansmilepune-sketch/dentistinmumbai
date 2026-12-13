/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped (no generated DB types in this repo) */
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import DentistsOnly from '@/components/national/DentistsOnly'
import InviteForm from '@/components/national/consultants/InviteForm'
import { adminDb, getViewerDentist, isMissingColumnError, isNationalRequest, ui } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { consultantsEnabled, money, prettyPhone, readLines, whenLine } from '@/lib/consultants'
import { MAX_ROUNDS, feeLabel } from '@/lib/consultantFees'
import RequestActions, { type FeeState } from './RequestActions'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { absolute: 'Consultant Requests | Dentist In India' },
  robots: { index: false, follow: false },
}

const STATUS: Record<string, [string, string, string]> = {
  sent: ['Waiting for reply', '#FEF3C7', '#78350F'],
  accepted: ['Confirmed', '#DCFCE7', '#166534'],
  other_day: ['New day suggested', '#FEF3C7', '#78350F'],
  declined: ["Can't take it", '#F1F5F9', '#475569'],
  cancelled: ['Cancelled', '#F1F5F9', '#475569'],
}

type Req = Record<string, any>

// Requests to me (as a consultant) and from me (as a GP): screens 4 and 8
// of the approved mockup. WhatsApp links open this page.
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  if (!(await isNationalRequest())) notFound()
  const sp = await searchParams
  const viewer = await getViewerDentist()
  if (!viewer) return <DentistsOnly next="/consultants/requests" title="Consultant requests are for dentists" />
  if (!consultantsEnabled()) {
    return (
      <NationalShell badge="Consultants">
        <main style={{ ...ui.page, maxWidth: 640 }}>
          <div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>Consultant requests open soon. <Link href="/consultants/setup" style={{ color: '#1D4ED8', fontWeight: 700 }}>List Your Visit Days</Link></p></div>
        </main>
      </NationalShell>
    )
  }

  const db = adminDb()
  const [mine, toMe, prof] = await Promise.all([
    db.from('consultant_requests').select('*').eq('gp_id', viewer.id).order('created_at', { ascending: false }).limit(30),
    db.from('consultant_requests').select('*').eq('consultant_id', viewer.id).order('created_at', { ascending: false }).limit(30),
    db.from('consultant_profiles').select('dentist_id, paused').eq('dentist_id', viewer.id).maybeSingle(),
  ])
  if (isMissingColumnError(mine.error)) {
    return <NationalShell badge="Consultants"><main style={{ ...ui.page, maxWidth: 640 }}><div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>Consultant requests open soon.</p></div></main></NationalShell>
  }
  const sent = (mine.data || []) as Req[]
  const incoming = (toMe.data || []) as Req[]
  const isConsultant = !!prof.data

  // Fee history (3 Dec 2026). Missing before the fees SQL runs: no history.
  const reqIds = [...sent, ...incoming].filter(r => r.fee_status).map(r => r.id as string)
  const { data: offerRows } = reqIds.length
    ? await db.from('consultant_fee_offers').select('request_id, by_role, total, note, created_at').in('request_id', reqIds).order('created_at')
    : { data: [] as Req[] }
  const offersOf = new Map<string, Req[]>()
  for (const o of (offerRows || []) as Req[]) offersOf.set(o.request_id, [...(offersOf.get(o.request_id) || []), o])
  const feeOf = (r: Req): FeeState | undefined => r.fee_status ? {
    status: r.fee_status, lines: readLines(r.fee_lines), round: r.fee_round || 0,
    visitCharge: typeof r.visit_charge === 'number' ? r.visit_charge : null,
    visitAsk: typeof r.visit_ask === 'number' ? r.visit_ask : null,
  } : undefined
  // After the last round, both see each other's number to settle it on a call.
  const callTime = (r: Req) => r.status === 'sent' && r.fee_status === 'consultant_offered' && (r.fee_round || 0) >= MAX_ROUNDS
  const feeBlock = (r: Req, side: 'gp' | 'consultant', other: string) => {
    const f = feeOf(r)
    if (!f || !f.lines.length) return null
    const hist = offersOf.get(r.id) || []
    const who = (by: string) => by === side ? 'You' : other
    return (
      <div style={{ background: '#F8FAFC', borderRadius: 12, padding: '10px 12px', fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <b style={{ fontSize: 13, color: '#475569' }}>Fee</b>
        <span>{f.lines.map(l => `${l.qty} × ${l.name} (${feeLabel(l)}${l.type === 'percent' && l.patient_fee ? ` of ₹${l.patient_fee.toLocaleString('en-IN')}` : ''})`).join(', ')}{f.visitCharge ? ` · visit ₹${f.visitCharge.toLocaleString('en-IN')}` : ''}</span>
        {typeof r.listed_total === 'number' && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{side === 'consultant' ? 'Your Fee' : 'Their Fee'}</span><b>{money(r.listed_total, f.lines)}</b></div>}
        {hist.map((o, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span>{o.by_role === 'gp' ? `${who('gp')} asked` : `${who('consultant')} offered a new price`}{o.note ? <span style={{ color: '#64748B' }}> · “{o.note}”</span> : null}</span>
            <b>{money(o.total, f.lines)}</b>
          </div>
        ))}
        {f.status === 'agreed' && typeof r.agreed_total === 'number' && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534', fontWeight: 700 }}><span>✓ Fee Agreed</span><span>{money(r.agreed_total, f.lines)}</span></div>}
        {f.status === 'listed' && r.status === 'sent' && <span style={{ color: '#64748B' }}>{side === 'gp' ? 'You accepted their fee.' : 'They accepted your fee.'}</span>}
      </div>
    )
  }
  const feePill = (r: Req, side: 'gp' | 'consultant') => {
    if (r.status !== 'sent') return null
    if (r.fee_status === 'gp_asked') return side === 'consultant' ? ['Fee to answer', '#FEF3C7', '#78350F'] : ['Negotiating fee', '#EFF6FF', '#1D4ED8']
    if (r.fee_status === 'consultant_offered') return side === 'gp' ? ['New price to answer', '#FEF3C7', '#78350F'] : ['Negotiating fee', '#EFF6FF', '#1D4ED8']
    return null
  }

  const ids = Array.from(new Set([...sent.map(r => r.consultant_id), ...incoming.map(r => r.gp_id)]))
  const { data: people } = ids.length
    ? await db.from('dentists').select('id, name, slug, clinic_name, phone, whatsapp, areas(name)').in('id', ids)
    : { data: [] as Req[] }
  type Person = { id: string; name: string; slug: string; clinic_name: string | null; area_name: string | null; num: string }
  const byId = new Map<string, Person>(((people || []) as Req[]).map(p => {
    const area = Array.isArray(p.areas) ? p.areas[0] : p.areas
    return [p.id, { id: p.id, name: p.name, slug: p.slug, clinic_name: p.clinic_name || null, area_name: area?.name || null, num: prettyPhone(p.whatsapp || p.phone) }]
  }))
  const justSent = sp.sent ? sent.find(r => r.id === sp.sent) : null
  const me = { clinic_name: null as string | null, area_name: null as string | null }

  const pill = (s: string, over?: string[] | null) => { const [t, bg, c] = over || STATUS[s] || STATUS.sent; return <span style={ui.pill(bg, c)}>{t}</span> }
  const xrays = (r: Req) => (r.xray_urls || []).length ? (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {(r.xray_urls as string[]).map(u => (
        <a key={u} href={u} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt="X-ray" style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover', background: '#0F1923' }} />
        </a>
      ))}
    </div>
  ) : null

  return (
    <NationalShell badge="Consultants">
      <main style={{ ...ui.page, maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <h1 style={ui.h1}>Consultant Requests</h1>
          <p style={ui.sub}>Requests you sent and, if you visit clinics, requests sent to you.</p>
        </div>

        {justSent && (
          <div style={{ background: justSent.wa_sent ? '#E8F7EE' : '#FFF7E6', color: justSent.wa_sent ? '#166534' : '#78350F', borderRadius: 12, padding: 14, fontSize: 14 }}>
            <b style={{ display: 'block', fontFamily: 'var(--font-heading)', fontSize: 15.5 }}>Request sent to {drName(byId.get(justSent.consultant_id)?.name)}</b>
            {justSent.wa_sent ? 'They got it on WhatsApp. You get a WhatsApp message when they reply.' : 'Saved. We could not reach them on WhatsApp just now, so they will see it here when they sign in.'}
          </div>
        )}

        {(isConsultant || incoming.length > 0) && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ ...ui.h2, margin: 0 }}>Requests to You</h2>
            {prof.data?.paused && <p style={{ ...ui.sub, margin: 0 }}>Your listing is paused. <Link href="/consultants/setup" style={{ color: '#1D4ED8', fontWeight: 700 }}>Turn It Back On</Link></p>}
            {incoming.length === 0 && <div style={ui.card}><p style={{ ...ui.sub, margin: 0 }}>No requests yet. Invite the clinics you already visit so they can book you here.</p></div>}
            {incoming.map(r => {
              const gp = byId.get(r.gp_id)
              return (
                <article key={r.id} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <b style={{ fontFamily: 'var(--font-heading)', fontSize: 15.5 }}>{drName(gp?.name)}</b>
                      <div style={{ fontSize: 13, color: '#64748B' }}>{[gp?.clinic_name, gp?.area_name].filter(Boolean).join(', ')}</div>
                    </div>
                    {pill(r.status, feePill(r, 'consultant'))}
                  </div>
                  <div style={{ fontSize: 14 }}><b>When:</b> {whenLine(r as any, gp)}</div>
                  <div style={{ fontSize: 14 }}><b>For:</b> {r.procedures}</div>
                  {r.note && <div style={{ fontSize: 14, color: '#334155' }}>{r.note}</div>}
                  {xrays(r)}
                  {r.status === 'other_day' && r.suggested_day && <div style={{ fontSize: 13.5, color: '#78350F' }}>You suggested {r.suggested_day}. Waiting for them to confirm.</div>}
                  {feeBlock(r, 'consultant', drName(gp?.name))}
                  {(r.status === 'accepted' || callTime(r)) && gp?.num && <div style={{ fontSize: 14 }}>{callTime(r) ? 'Settle it on a call: ' : 'Their number: '}<b>{gp.num}</b></div>}
                  <RequestActions id={r.id} side="consultant" status={r.status} suggestedDay={r.suggested_day} rating={null} fee={feeOf(r)} otherName={drName(gp?.name)} />
                </article>
              )
            })}
          </section>
        )}

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ ...ui.h2, margin: 0 }}>Requests You Sent</h2>
          {sent.length === 0 && (
            <div style={ui.card}>
              <p style={{ ...ui.sub, margin: '0 0 10px' }}>You haven&apos;t requested a consultant yet.</p>
              <Link href="/consultants" style={ui.btn}>Find a Consultant</Link>
            </div>
          )}
          {sent.map(r => {
            const c = byId.get(r.consultant_id)
            return (
              <article key={r.id} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <Link href={c?.slug ? `/consultants/${c.slug}` : '/consultants'} style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15.5, color: '#0F1923', textDecoration: 'none' }}>{drName(c?.name)}</Link>
                  {pill(r.status, feePill(r, 'gp'))}
                </div>
                <div style={{ fontSize: 14 }}><b>When:</b> {whenLine(r as any, me).replace('patient to your clinic', 'patient to their clinic')}</div>
                <div style={{ fontSize: 14 }}><b>For:</b> {r.procedures}</div>
                {r.status === 'other_day' && (
                  <div style={{ fontSize: 13.5, color: '#78350F' }}>{r.suggested_day ? `${drName(c?.name)} suggests ${r.suggested_day}.` : `${drName(c?.name)} is choosing another day.`}</div>
                )}
                {feeBlock(r, 'gp', drName(c?.name))}
                {(r.status === 'accepted' || callTime(r)) && c?.num && <div style={{ fontSize: 14 }}>{callTime(r) ? 'Settle it on a call: ' : 'Their number: '}<b>{c.num}</b></div>}
                {r.status === 'declined' && <Link href="/consultants" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 700 }}>Find Another Consultant ›</Link>}
                <RequestActions id={r.id} side="gp" status={r.status} suggestedDay={r.suggested_day} rating={r.gp_rating} fee={feeOf(r)} otherName={drName(c?.name)} />
              </article>
            )
          })}
        </section>

        {isConsultant ? (
          <details style={ui.card}>
            <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 15 }}>Invite the clinics you already visit</summary>
            <p style={{ ...ui.sub, margin: '8px 0 12px', fontSize: 14 }}>They get one WhatsApp message and can book your visits here instead of calling.</p>
            <InviteForm role="clinic" />
          </details>
        ) : (
          <Link href="/consultants/setup" style={{ fontSize: 14, color: '#1D4ED8', fontWeight: 700 }}>Do you visit clinics as a consultant? List your visit days ›</Link>
        )}
      </main>
    </NationalShell>
  )
}
