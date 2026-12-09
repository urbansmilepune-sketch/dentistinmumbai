'use client'

// Sponsor Audience (9 Dec 2026): the numbers a dental brand pays for. Totals
// only, never names; groups under 10 dentists are folded into "Other" so no
// one can be picked out. Used in Admin › Sponsor Audience and in the
// printable pack at /admin/sponsor-pack (Save as PDF).

import type { Sponsor } from '@/lib/adminCeo'
import { Bars, C, Card, card, grid, num } from './ceoUi'

export const FIRST_DEAL_TARGET = 2000

export default function SponsorView({ data, pack }: { data: Sponsor; pack?: boolean }) {
  const ready = Math.min(100, (data.active30 / FIRST_DEAL_TARGET) * 100)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {pack && (
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 22 }}>dentist<span style={{ color: C.blue }}>IN</span> <span style={{ fontSize: 14, color: C.muted, fontWeight: 600 }}>Audience For Sponsors</span></div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>India&apos;s professional network for dentists · dentistinindia.in · {new Date(data.asOf).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}</div>
          </div>
          <div style={{ fontSize: 12, color: C.faint }}>Totals only. Groups under {data.minGroup} dentists are combined.</div>
        </header>
      )}

      <section style={{ background: C.navy, color: '#fff', borderRadius: 18, padding: '22px 26px', ...grid(300) }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', color: '#93C5FD' }}>{pack ? 'THE AUDIENCE' : 'SPONSOR READINESS'}</div>
          {pack ? (
            <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8, lineHeight: 1.35 }}>Verified dentists who use dentistIN to run their clinic, learn from real cases and follow colleagues.</div>
          ) : (
            <>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8, lineHeight: 1.35 }}>Brands buy <span style={{ color: C.orange }}>active</span> dentists, not sign-ups. {num(data.active30)} active in the last 30 days. Working target for first brand deals: {num(FIRST_DEAL_TARGET)}.</div>
              <div style={{ height: 10, background: '#334155', borderRadius: 99, marginTop: 14, overflow: 'hidden' }}><div style={{ width: `${Math.max(1, ready)}%`, height: '100%', background: C.orange }} /></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#CBD5E1', marginTop: 6 }}><span>{num(data.active30)} now</span><span>{num(FIRST_DEAL_TARGET)} first deals</span><span>20,000 gate</span></div>
            </>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          <Big n={data.verified} label="Verified Dentists" />
          <Big n={data.specialists} label="Specialists (MDS)" />
          <Big n={data.active30} label="Active Last 30 Days" />
          <Big n={data.profileViews30} label="Patient Profile Views, 30 Days" />
        </div>
      </section>

      <div style={grid(300)}>
        <Card title="Who They Are: By Specialty" note="Dentists offering each kind of treatment">
          <Bars rows={data.specialties} labelWidth={150} />
        </Card>
        <Card title="Where They Are" note="By city, and by type of dentist">
          <Bars rows={data.cities} color={C.navy} labelWidth={130} />
          <div style={{ borderTop: `1px solid ${C.track}`, marginTop: 14, paddingTop: 14 }}>
            <Bars rows={data.types} color={C.orange} labelWidth={170} />
          </div>
        </Card>
        <Card title="What They Talk About" note="Live cases by topic, and how often they were viewed">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead><tr>{['Topic', 'Cases', 'Views'].map((h, i) => <th key={h} style={{ textAlign: i ? 'right' : 'left', fontSize: 12, color: C.faint, fontWeight: 600, padding: '4px 0' }}>{h}</th>)}</tr></thead>
            <tbody>{data.topics.map(t => <tr key={t.label} style={{ borderTop: `1px solid ${C.track}` }}><td style={{ padding: '7px 0' }}>{t.label}</td><td style={{ textAlign: 'right' }}>{num(t.cases)}</td><td style={{ textAlign: 'right', fontWeight: 700 }}>{num(t.views)}</td></tr>)}</tbody>
          </table>
          <div style={{ borderTop: `1px solid ${C.track}`, marginTop: 12, paddingTop: 12 }}>
            <b style={{ fontSize: 14 }}>Brands Dentists Recommend</b>
            {data.brands.length ? <div style={{ marginTop: 8 }}><Bars rows={data.brands} labelWidth={130} /></div> : <p style={{ margin: '6px 0 0', fontSize: 13, color: C.faint }}>None recommended yet.</p>}
          </div>
        </Card>
      </div>

      <Card title={pack ? 'Ways To Reach Them' : 'What We Can Sell, And What It Reaches Today'} note="Each slot's reach is measured, so the brand gets a report after">
        <div style={grid(210)}>
          <Slot name="Contest Prize Sponsor" what="Brand gives the prize; name on the contest page, entries and winner posts" n={data.slots.contestEntries30} unit="contest entries, last 30 days" />
          <Slot name="Topic Sponsor" what='For example "Implant Cases, presented by Brand" on every implant case' n={data.slots.implantViews} unit={`views on ${num(data.slots.implantCases)} implant cases`} />
          <Slot name="Featured Event Or Course" what="Paid listing on Events, plus a WhatsApp alert to matching dentists" n={data.slots.alertable} unit="verified dentists who get event alerts" />
          <Slot name="Daily Brief Slot" what="One sponsored line in the 2-Minute Brief in the app" n={data.slots.appToday} unit="dentists opened the app today" />
        </div>
      </Card>

      <Card title="Growth Brands Will Ask About">
        <div style={grid(200)}>
          <div style={{ background: C.soft, borderRadius: 12, padding: 12 }}><b style={{ fontSize: 13 }}>New Dentists</b><div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{num(data.newDentists30)}</div><div style={{ fontSize: 12, color: C.faint }}>last 30 days</div></div>
          <div style={{ background: C.soft, borderRadius: 12, padding: 12 }}><b style={{ fontSize: 13 }}>WhatsApp Read Rate</b><div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{data.whatsappReadPct == null ? '—' : `${data.whatsappReadPct}%`}</div><div style={{ fontSize: 12, color: C.faint }}>last 7 days</div></div>
          <div style={{ background: C.soft, borderRadius: 12, padding: 12, gridColumn: 'span 2' }}>
            <b style={{ fontSize: 13 }}>Active Dentists By Week</b>
            <div style={{ marginTop: 8 }}><Bars rows={data.activeByWeek} labelWidth={130} /></div>
          </div>
        </div>
      </Card>
    </div>
  )
}

function Big({ n, label }: { n: number; label: string }) {
  return <div><div style={{ fontSize: 26, fontWeight: 800 }}>{num(n)}</div><div style={{ fontSize: 12, color: '#CBD5E1' }}>{label}</div></div>
}

function Slot({ name, what, n, unit }: { name: string; what: string; n: number; unit: string }) {
  return (
    <div style={{ ...card, padding: 14 }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{name}</div>
      <div style={{ fontSize: 12, color: C.muted, marginTop: 4, minHeight: 34 }}>{what}</div>
      <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8 }}>{num(n)}</div>
      <div style={{ fontSize: 12, color: C.faint }}>{unit}</div>
    </div>
  )
}
