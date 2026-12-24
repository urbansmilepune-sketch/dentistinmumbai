'use client'

// Admin › CEO Home (9 Dec 2026). The one number (Week-12 active dentists vs
// the 20,000 gate), headline numbers vs the period before, what needs action,
// dentist types, the dentist journey, sources, cities, engagement, WhatsApp
// and money. Data: /api/admin/ceo (src/lib/adminCeo.ts). This file only draws.

import { useCallback, useEffect, useState } from 'react'
import type { CeoHome, ListFilter, Period, TypeFilter } from '@/lib/adminCeo'
import { DENTIST_TYPE_LABEL } from '@/lib/dentistType'
import PuneScoreboard from './PuneScoreboard'
import { Bars, C, Card, ErrorBox, Kpi, Loading, Segmented, TYPE_DOT, TYPE_OPTIONS, grid, num, pct } from './ceoUi'

const PERIODS: { id: Period; label: string }[] = [
  { id: 7, label: 'This Week' }, { id: 30, label: 'This Month' }, { id: 90, label: '90 Days' },
]

function delta(now: number, prev: number): { text: string; tone: 'up' | 'down' | 'flat' } {
  if (now === prev) return { text: 'same as before', tone: 'flat' }
  const d = now - prev
  return { text: `${d > 0 ? '+' : ''}${d} vs before`, tone: d > 0 ? 'up' : 'down' }
}

function greeting(): string {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }))
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening'
}

export default function CeoHomeTab({ cityFilter, onGo, signupWeeks }: { cityFilter: string | null; onGo: (section: string, listFilter?: ListFilter) => void; signupWeeks?: { label: string; count: number }[] }) {
  const [period, setPeriod] = useState<Period>(7)
  const [type, setType] = useState<TypeFilter>('all')
  const [data, setData] = useState<CeoHome | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    const q = new URLSearchParams({ view: 'home', period: String(period), type })
    if (cityFilter) q.set('city', cityFilter)
    fetch(`/api/admin/ceo?${q}`, { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not load'); setData(j) })
      .catch(e => setError(e.message || 'Could not load'))
  }, [period, type, cityFilter])
  useEffect(() => { load() }, [load])

  const pLabel = period === 7 ? 'This Week' : period === 30 ? 'This Month' : '90 Days'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 13, color: C.muted }}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}
            {data && ` · Updated ${new Date(data.asOf).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`}
          </div>
          <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.text }}>{greeting()}, Ashish</h1>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Segmented label="Period" value={period} options={PERIODS} onChange={setPeriod} dark />
          <Segmented label="Dentist type" value={type} options={TYPE_OPTIONS} onChange={setType} />
        </div>
      </header>

      {(!cityFilter || cityFilter === 'pune') && <PuneScoreboard />}

      {error && <ErrorBox msg={error} retry={load} />}
      {!data && !error && <Loading what="the CEO numbers" />}

      {data && (
        <>
          <section style={{ background: C.navy, color: '#fff', borderRadius: 18, padding: '22px 26px', display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ flex: '1 1 380px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', color: '#93C5FD' }}>THE ONE NUMBER · MONETISATION GATE</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 48, fontWeight: 800 }}>{num(data.week12.active)}</span>
                <span style={{ fontSize: 18, color: '#CBD5E1' }}>of {num(data.week12.target)} Week-12 Active Dentists</span>
              </div>
              <div style={{ height: 10, background: '#334155', borderRadius: 99, marginTop: 12, overflow: 'hidden' }}>
                <div style={{ width: `${Math.max(0.6, (data.week12.active / data.week12.target) * 100)}%`, height: '100%', background: C.orange }} />
              </div>
              <div style={{ fontSize: 13, color: '#CBD5E1', marginTop: 10 }}>
                Active = installed the app 12+ weeks ago, opened it 4 of the last 7 days, 70+ minutes that week.
                {!data.week12.sqlRun && ' (Week-12 SQL not run yet.)'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
              <div><div style={{ fontSize: 26, fontWeight: 800 }}>{num(data.week12.installs)}</div><div style={{ fontSize: 12, color: '#CBD5E1' }}>App Installs</div></div>
              <div><div style={{ fontSize: 26, fontWeight: 800 }}>{num(data.week12.appWeek)}</div><div style={{ fontSize: 12, color: '#CBD5E1' }}>Opened App This Week</div></div>
              <div><button onClick={() => onGo('week-12')} style={{ border: '1px solid #334155', background: 'none', color: '#fff', borderRadius: 10, padding: '10px 14px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', minHeight: 44 }}>Week-12 Details</button></div>
            </div>
          </section>

          <section aria-label="Headline numbers" style={grid(220)}>
            {(() => {
              const k = data.kpis
              const s = delta(k.newNow, k.newPrev)
              const a = delta(k.activeNow, k.activePrev)
              return (
                <>
                  <Kpi label="Total Dentists" value={num(k.total)} delta={`+${k.newNow} ${pLabel.toLowerCase()}`} deltaTone={k.newNow ? 'up' : 'flat'} note={data.types.map(t => `${num(t.total)} ${DENTIST_TYPE_LABEL[t.type]}`).join(' · ')} />
                  <Kpi label={`New Sign-Ups · ${pLabel}`} value={num(k.newNow)} delta={s.text} deltaTone={s.tone} note={`${num(k.verified)} of all ${num(k.total)} verified`} />
                  <Kpi label={`Active Dentists · ${pLabel}`} value={num(k.activeNow)} delta={a.text} deltaTone={a.tone} note={`${num(k.activeToday)} today · ${num(k.active30)} in 30 days · website + app`} />
                  <Kpi label="On India Network" value={num(k.onIndia)} delta={`${pct(k.onIndia, k.total)} of all`} deltaTone={k.onIndia / Math.max(1, k.total) < 0.5 ? 'down' : 'up'} note="Signed in to dentistinindia.in at least once" />
                  <Kpi label={`Cases + Comments · ${pLabel}`} value={num(k.casesComments)} note={`${k.casesNow} cases, ${k.commentsNow} comments · ${k.liveCases} cases live`} />
                  <Kpi label="Patient Bookings · 30 Days" value={num(k.bookings30)} note="City sites" />
                </>
              )
            })()}
          </section>

          <div style={grid(420)}>
            <Card title="Needs You Now" note="Biggest growth lever first. Tap to open the list.">
              {data.needs.length === 0 && <p style={{ margin: 0, fontSize: 14, color: C.faint }}>Nothing waiting. Nice.</p>}
              {data.needs.map(n => (
                <button key={n.title} onClick={() => onGo(n.section, n.listFilter)}
                  style={{ display: 'flex', width: '100%', gap: 12, alignItems: 'center', padding: '12px 0', border: 0, borderTop: `1px solid ${C.track}`, background: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: C.text, minHeight: 56 }}>
                  <span style={{ minWidth: 56, textAlign: 'center', fontWeight: 800, fontSize: 18, padding: '6px 4px', borderRadius: 10, background: n.tone === 'hot' ? '#FDE3CF' : n.tone === 'warm' ? '#DCEBFE' : '#E2E8F0' }}>{num(n.n)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 600, fontSize: 14 }}>{n.title}</span>
                    {n.why && <span style={{ display: 'block', fontSize: 12, color: C.faint }}>{n.why}</span>}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: C.blue, whiteSpace: 'nowrap' }}>{n.cta}</span>
                </button>
              ))}
            </Card>

            <Card title="Dentist Types" note={`Working = Practising. Non-working = No Clinic Yet + Student. Active and new are ${pLabel.toLowerCase()}.`}>
              <div style={{ display: 'flex', height: 16, borderRadius: 99, overflow: 'hidden', background: C.track }}>
                {data.types.map(t => <div key={t.type} style={{ width: `${(t.total / Math.max(1, data.kpis.total)) * 100}%`, minWidth: t.total ? 4 : 0, background: TYPE_DOT[t.type] }} />)}
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 14, fontSize: 14 }}>
                <thead><tr>{['Type', 'Total', 'New', 'Active'].map((h, i) => <th key={h} style={{ textAlign: i ? 'right' : 'left', fontSize: 12, color: C.faint, fontWeight: 600, padding: '6px 0' }}>{h}</th>)}</tr></thead>
                <tbody>
                  {data.types.map(t => (
                    <tr key={t.type} style={{ borderTop: `1px solid ${C.track}` }}>
                      <td style={{ padding: '9px 0' }}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: TYPE_DOT[t.type], marginRight: 8 }} />{DENTIST_TYPE_LABEL[t.type]}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{num(t.total)}</td>
                      <td style={{ textAlign: 'right' }}>{num(t.newNow)}</td>
                      <td style={{ textAlign: 'right' }}>{num(t.activeNow)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: 14, padding: '10px 12px', background: C.orangeSoft, borderRadius: 10, fontSize: 13 }}>
                <b>{num(data.openToWork)} Open To Work</b> · {num(data.switchedThisMonth)} switched to Practising in the last 30 days.
              </div>
            </Card>
          </div>

          <Card title="Dentist Journey: Where People Drop Off" note="All time, for the type and city picked. The biggest drop is marked orange.">
            {(() => {
              let worst = '', worstRatio = 2
              data.funnel.forEach((f, i) => {
                if (i === 0) return
                const prev = data.funnel[i - 1].n
                const r = prev ? f.n / prev : 1
                if (prev > 0 && r < worstRatio) { worstRatio = r; worst = f.label }
              })
              return <Bars rows={data.funnel} highlight={worst} showPct={data.funnel[0]?.n || 1} labelWidth={210} />
            })()}
          </Card>

          <div style={grid(380)}>
            <Card title="Where Sign-Ups Come From" note="All dentists in this view, by how they joined">
              <Bars rows={data.sources} labelWidth={230} />
            </Card>
            <Card title="Dentists By City" note="No Clinic Yet and Students by the place they typed">
              <Bars rows={data.cities} color={C.navy} labelWidth={170} />
            </Card>
          </div>

          {signupWeeks && signupWeeks.length > 0 && (
            <Card title="New Sign-Ups Per Week" note="Last 8 weeks, newest at the bottom. Each row is the 7 days starting that date.">
              <Bars rows={signupWeeks.map(w => ({ label: `Week of ${w.label}`, n: w.count }))} labelWidth={150} />
            </Card>
          )}

          <div style={grid(300)}>
            <Card title={`Engagement · ${pLabel}`}>
              <Bars rows={data.engagement} labelWidth={140} />
            </Card>
            <Card title="WhatsApp · Last 7 Days">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 10, fontSize: 14 }}>
                <span>Sent</span><b>{num(data.whatsapp.sent)}</b>
                <span>Read</span><b>{num(data.whatsapp.read)} ({pct(data.whatsapp.read, data.whatsapp.sent)})</b>
                <span>Delivered, Not Read</span><b>{num(data.whatsapp.delivered)}</b>
                <span>Failed</span><b style={{ color: data.whatsapp.failed ? '#B4561A' : C.text }}>{num(data.whatsapp.failed)}</b>
              </div>
            </Card>
            <Card title="Money · Last 30 Days">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 10, fontSize: 14 }}>
                <span>Paid Featured Events</span><b>{num(data.money.paidEvents)} · ₹{num(data.money.paidEventsRupees)}</b>
                <span>Dentists On Paid Tiers</span><b>{num(data.money.paidTiers)}</b>
                <span>Patient Bookings</span><b>{num(data.money.bookings30)}</b>
              </div>
              <p style={{ margin: '10px 0 0', fontSize: 12, color: C.faint }}>Kept small on purpose: money waits for the 20,000 gate.</p>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
