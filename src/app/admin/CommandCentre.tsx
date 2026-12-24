'use client'

// Admin home: "Command centre" (approved 1 Dec 2026, mockup
// https://claude.ai/artifact/1fJqiqWdaAox9wHqU3W5QA). All numbers come from
// loadCommandCentre in src/lib/adminCommandCentre.ts; this file only draws.

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { CommandCentre as Data, Kpi } from '@/lib/adminCommandCentre'
import { CITY_CONFIGS } from '@/config/cities'

const C = {
  navy: '#0F172A', text: '#0F172A', muted: '#475569', border: '#E2E8F0', soft: '#F8FAFC',
  teal: '#1877F2', tealDark: '#1877F2', green: '#15803D', red: '#B91C1C', amber: '#B45309',
}

const card: React.CSSProperties = {
  background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, padding: '18px 20px',
  display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0,
}
const h2: React.CSSProperties = { margin: 0, fontSize: 16, fontWeight: 800, color: C.text, fontFamily: 'var(--font-heading)' }
const small: React.CSSProperties = { margin: 0, fontSize: 12, color: C.muted, lineHeight: 1.5 }

const cityName = (slug: string | null | undefined) =>
  slug ? ((CITY_CONFIGS as Record<string, { cityName: string }>)[slug]?.cityName ?? slug) : '—'
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : 'never'

function Tag({ tone, children }: { tone: 'ok' | 'warn' | 'off'; children: React.ReactNode }) {
  const s = tone === 'ok' ? { color: '#166534', background: '#DCFCE7' }
    : tone === 'warn' ? { color: '#92400E', background: '#FEF3C7' }
    : { color: '#475569', background: '#F1F5F9' }
  return <span style={{ ...s, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>{children}</span>
}

function CardHead({ title, id, tag }: { title: string; id: string; tag?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <h2 id={id} style={h2}>{title}</h2>
      {tag}
    </div>
  )
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 120},${30 - (v / max) * 26}`).join(' ')
  return (
    <svg viewBox="0 0 120 32" width="100%" height={34} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={C.teal} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function deltaColor(t: Kpi['trend']) { return t === 'up' ? C.green : t === 'down' ? C.red : C.muted }
function deltaText(k: Kpi) { return k.trend === 'up' ? `▲ ${k.delta}` : k.trend === 'down' ? `▼ ${k.delta}` : k.delta }

function Bar({ pct, color = C.teal }: { pct: number; color?: string }) {
  return (
    <div style={{ height: 10, background: '#F1F5F9', borderRadius: 999 }}>
      <div style={{ height: 10, borderRadius: 999, background: color, width: `${Math.max(pct > 0 ? 2 : 0, Math.min(100, pct))}%` }} />
    </div>
  )
}

function heat(v: number | null): React.CSSProperties {
  const base: React.CSSProperties = { height: 30, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 }
  if (v === null) return { ...base, background: C.soft, color: C.muted }
  const bg = v >= 60 ? '#1877F2' : v >= 40 ? '#1877F2' : v >= 25 ? '#B9DDF6' : '#D9EDFB'
  return { ...base, background: bg, color: v >= 40 ? '#fff' : C.text }
}

export default function CommandCentre({ data, citySelect, onNavigate, healthOnly }: {
  data: Data
  citySelect: React.ReactNode
  onNavigate: (section: string) => void
  /** Show only the Site Health card (Admin > System Health). */
  healthOnly?: boolean
}) {
  const router = useRouter()
  const params = useSearchParams()
  const [showNever, setShowNever] = useState(false)
  const needTotal = data.needs.reduce((s, n) => s + n.count, 0)

  function setPeriod(p: 1 | 7 | 30) {
    const sp = new URLSearchParams(params.toString())
    if (p === 7) sp.delete('period')
    else sp.set('period', String(p))
    const qs = sp.toString()
    router.push(qs ? `/admin?${qs}` : '/admin')
  }

  const periodLabel = data.period === 1 ? 'last 24 hours' : `last ${data.period} days`
  const maxFunnel = Math.max(1, data.funnel[0]?.n || 1)
  const maxSource = Math.max(1, ...data.sources.map(s => s.n))
  const h = data.health
  const sqlLeft = h.sqlPending.filter(s => !s.done)
  const cronsBad = h.crons ? h.crons.filter(c => c.ok === false || c.late) : []
  const cronsWaiting = h.crons ? h.crons.filter(c => !c.lastRun).length : 0

  const siteHealth = (
    <>
      {/* Site health */}
      <section aria-labelledby="cc-health" style={card}>
        <CardHead title="Site Health" id="cc-health" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
          {h.sentry.state === 'ok' && <Row label="Errors in Last 24 h (Sentry)" value={`${h.sentry.count}${h.sentry.more ? '+' : ''}`} color={h.sentry.count ? C.red : C.green} />}
          {h.sentry.state === 'off' && <Row label="Errors (Sentry)" value="Not connected" muted />}
          {h.sentry.state === 'error' && <Row label="Errors (Sentry)" value="Could not load" color={C.amber} />}
          {h.crons === null
            ? <Row label="Nightly Jobs" value="Run the SQL file to start" muted />
            : <Row label="Nightly Jobs OK" value={`${h.crons.filter(c => c.ok && !c.late).length} of ${h.crons.filter(c => c.lastRun).length} logged`} color={cronsBad.length ? C.amber : C.green} />}
          {h.google.state === 'ok' && h.google.sites.map(s => (
            <Row key={s.site} label={`Google clicks · ${s.site}`} value={`${s.clicks.toLocaleString('en-IN')} ${s.clicks >= s.prevClicks ? '▲' : '▼'} ${s.prevClicks.toLocaleString('en-IN')}`} />
          ))}
          {h.google.state === 'off' && <Row label="Google Search Console" value="Not connected" muted />}
          {h.google.state === 'error' && <Row label="Google Search Console" value="Could not load" color={C.amber} />}
          <Row label="SQL files not run yet" value={String(sqlLeft.length)} color={sqlLeft.length ? C.amber : C.green} />
        </div>
        {h.sentry.state === 'ok' && h.sentry.top.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {h.sentry.top.map(t => (
              <a key={t.title + t.link} href={t.link || undefined} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: C.tealDark }}>{t.title} ({t.events})</a>
            ))}
          </div>
        )}
        {cronsBad.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {cronsBad.map(c => (
              <span key={c.job} style={{ fontSize: 12, color: C.amber }}>
                {c.label}: {c.ok === false ? 'failed' : 'late'} · last run {fmtDate(c.lastRun)}
              </span>
            ))}
          </div>
        )}
        {cronsWaiting > 0 && h.crons && <p style={small}>{cronsWaiting} of {h.crons.length} jobs have no run logged yet (logging starts after this update).</p>}
        {sqlLeft.length > 0 && <p style={small}>Still to run: {sqlLeft.map(s => s.file).join(', ')}</p>}
        {(h.sentry.state === 'off' || h.google.state === 'off') && (
          <p style={small}>Sentry and Google numbers appear once their keys are added in Vercel (see the PR notes).</p>
        )}
      </section>
    </>
  )


  // Admin > System Health (24 Dec 2026): CEO Home already shows the headline
  // numbers, so this tab now shows only the site checks.
  if (healthOnly) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, color: C.text, maxWidth: 760 }}>
        <header>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, fontFamily: 'var(--font-heading)' }}>System Health</h1>
          <p style={{ ...small, fontSize: 13, marginTop: 4 }}>
            Errors, nightly jobs, Google clicks and SQL files still to run. {new Date(data.generatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
          </p>
        </header>
        {siteHealth}
        {data.notes.length > 0 && <p style={small}>{data.notes.join(' ')}</p>}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, color: C.text }}>

      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, fontFamily: 'var(--font-heading)' }}>Command Centre</h1>
          <p style={{ ...small, fontSize: 13, marginTop: 4 }}>
            {new Date(data.generatedAt).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} · {periodLabel}, compared with the period before
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {citySelect}
          <div role="group" aria-label="Period" style={{ display: 'flex', background: '#E2E8F0', borderRadius: 10, padding: 3, gap: 2 }}>
            {([1, 7, 30] as const).map(p => (
              <button key={p} type="button" onClick={() => setPeriod(p)} aria-pressed={data.period === p}
                style={{ height: 36, border: 0, borderRadius: 8, padding: '0 12px', fontFamily: 'inherit', fontSize: 13, cursor: 'pointer',
                  fontWeight: data.period === p ? 700 : 600, background: data.period === p ? '#fff' : 'transparent', color: data.period === p ? C.text : '#334155' }}>
                {p === 1 ? 'Today' : `${p} days`}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Needs you now */}
      <section aria-labelledby="cc-needs" style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 id="cc-needs" style={h2}>Needs you now {needTotal > 0 && <span style={{ fontWeight: 600, color: C.amber }}>· {needTotal}</span>}</h2>
          <span style={small}>Tap a card to open that queue.</span>
        </div>
        {data.needs.length === 0 ? (
          <p style={{ ...small, fontSize: 14, color: C.green, fontWeight: 600 }}>All clear. Nothing is waiting on you.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            {data.needs.map(n => (
              <button key={n.key} type="button" onClick={() => onNavigate(n.section)}
                style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.text, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4, background: C.soft, minHeight: 44 }}>
                <span style={{ fontSize: 26, fontWeight: 800, color: n.tone === 'red' ? C.red : C.amber }}>{n.count}</span>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{n.label}</span>
                {n.sub && <span style={{ fontSize: 12, color: C.muted }}>{n.sub}</span>}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Headline numbers */}
      <section aria-label="Headline numbers" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 12 }}>
        {data.kpis.map(k => (
          <div key={k.key} style={{ ...card, gap: 6, padding: '16px 18px' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.muted }}>{k.label}</span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 30, fontWeight: 800 }}>{k.value}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: deltaColor(k.trend) }}>{deltaText(k)}</span>
            </div>
            <Spark values={k.spark} />
            <span style={{ fontSize: 12, color: C.muted }}>{k.foot}</span>
          </div>
        ))}
      </section>
      <p style={{ ...small, marginTop: -12 }}>Small lines show the last 8 weeks.</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: 12 }}>

        {/* Dentist journey */}
        <section aria-labelledby="cc-funnel" style={card}>
          <CardHead title="Dentist Journey on dentistinindia.in" id="cc-funnel" />
          {data.funnel.map((f, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                <span style={{ fontWeight: 600 }}>{f.label}</span>
                <span style={{ whiteSpace: 'nowrap' }}><b>{f.n.toLocaleString('en-IN')}</b>{f.pctOfPrev !== null && <span style={{ color: C.muted }}> · {f.pctOfPrev}%</span>}</span>
              </div>
              <Bar pct={(f.n / maxFunnel) * 100} />
            </div>
          ))}
          <p style={small}>Percent: claimed is a share of live profiles; the rest are shares of claimed dentists. Active = did anything in the {periodLabel}.</p>
          {data.neverPosted.length > 0 && (
            <div>
              <button type="button" onClick={() => setShowNever(v => !v)}
                style={{ minHeight: 44, width: '100%', borderRadius: 10, border: 0, background: C.navy, color: '#fff', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {showNever ? 'Hide' : 'Show'} claimed dentists who never posted ({data.funnel[1].n - data.funnel[2].n})
              </button>
              {showNever && (
                <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 8, border: `1px solid ${C.border}`, borderRadius: 10 }}>
                  {data.neverPosted.map(d => (
                    <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '8px 12px', borderTop: `1px solid #F1F5F9`, fontSize: 13 }}>
                      <span style={{ fontWeight: 600 }}>{d.name}</span>
                      <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{cityName(d.city)} · claimed {new Date(d.claimedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                    </div>
                  ))}
                  {data.funnel[1].n - data.funnel[2].n > data.neverPosted.length && <p style={{ ...small, padding: '8px 12px' }}>Showing the newest 100.</p>}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Retention */}
        <section aria-labelledby="cc-ret" style={card}>
          <CardHead title="Do dentists come back?" id="cc-ret" />
          <p style={small}>Of the dentists who claimed their profile in each week, the share who did anything in their 1st, 2nd, 3rd and 4th week (posted, replied, liked, followed, opened the India site or their dashboard).</p>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '120px repeat(4, minmax(52px, 1fr))', gap: 4, fontSize: 12, minWidth: 340 }}>
              <span />
              {['Week 1', 'Week 2', 'Week 3', 'Week 4'].map(w => <span key={w} style={{ textAlign: 'center', color: C.muted, fontWeight: 600 }}>{w}</span>)}
              {data.cohorts.map(c => (
                <Cohort key={c.label} label={c.label} size={c.size} cells={c.cells} />
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
            <span><b>Cases Posted:</b> {data.network.cases} <span style={{ color: data.network.cases >= data.network.prevCases ? C.green : C.red }}>({data.network.cases >= data.network.prevCases ? '▲' : '▼'} from {data.network.prevCases})</span></span>
            <span><b>Comments:</b> {data.network.comments}</span>
            <span><b>Likes:</b> {data.network.likes}</span>
            <span><b>New Follows:</b> {data.network.follows}</span>
          </div>
          <p style={small}>Visits to the India site are counted from 1 Dec 2026, so earlier weeks only show posting, replying, liking, following and dashboard logins.</p>
        </section>

        {/* Patients by city */}
        <section aria-labelledby="cc-pat" style={card}>
          <CardHead title={`Patients by city · ${periodLabel}`} id="cc-pat" />
          {data.cities.length === 0 ? <p style={small}>No patient activity in this period.</p> : (
            <div style={{ overflowX: 'auto', maxHeight: 340, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 420 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: C.muted }}>
                    <th style={{ padding: '6px 4px', fontWeight: 600 }}>City</th>
                    <th style={{ padding: '6px 4px', fontWeight: 600, textAlign: 'right' }}>Profile Views</th>
                    <th style={{ padding: '6px 4px', fontWeight: 600, textAlign: 'right' }}>Call / WhatsApp taps</th>
                    <th style={{ padding: '6px 4px', fontWeight: 600, textAlign: 'right' }}>Bookings</th>
                    <th style={{ padding: '6px 4px', fontWeight: 600, textAlign: 'right' }}>Before</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cities.map(r => (
                    <tr key={r.city} style={{ borderTop: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '8px 4px', fontWeight: 600 }}>{cityName(r.city)}</td>
                      <td style={{ padding: '8px 4px', textAlign: 'right' }}>{r.views.toLocaleString('en-IN')}</td>
                      <td style={{ padding: '8px 4px', textAlign: 'right' }}>{r.taps.toLocaleString('en-IN')}</td>
                      <td style={{ padding: '8px 4px', textAlign: 'right', fontWeight: 700 }}>{r.bookings}</td>
                      <td style={{ padding: '8px 4px', textAlign: 'right', color: r.bookings > r.prevBookings ? C.green : r.bookings < r.prevBookings ? C.red : C.muted, fontWeight: 600 }}>{r.prevBookings}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.citiesCapped && <p style={small}>Very busy period: views and taps count the first 60,000 events only.</p>}
          <div style={{ borderTop: `1px dashed #CBD5E1`, paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>Patients searched, found nothing</span>
              {data.searchMisses === null && <Tag tone="warn">Run the SQL File to Start</Tag>}
            </div>
            {data.searchMisses && data.searchMisses.length === 0 && <span style={small}>None in this period.</span>}
            {data.searchMisses && data.searchMisses.map(m => (
              <div key={m.city + m.q} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                <span>&ldquo;{m.q}&rdquo; <span style={{ color: C.muted }}>· {cityName(m.city)}</span></span>
                <b>{m.n}</b>
              </div>
            ))}
          </div>
        </section>

        {/* Sources */}
        <section aria-labelledby="cc-src" style={card}>
          <CardHead title="Where new dentists came from · 30 days" id="cc-src" />
          {data.sources.length === 0 ? <p style={small}>No new dentists in the last 30 days.</p> : data.sources.map(s => (
            <div key={s.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 44px minmax(60px, 120px)', gap: 10, alignItems: 'center', fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{s.label}</span>
              <span style={{ textAlign: 'right', fontWeight: 700 }}>{s.n}</span>
              <Bar pct={(s.n / maxSource) * 100} color={C.tealDark} />
            </div>
          ))}
          {data.topReferrers.length > 0 && (
            <p style={small}><b>Top Referrers:</b> {data.topReferrers.map(r => `${r.name} (${r.n})`).join(', ')}</p>
          )}
          <p style={small}>City sign-ups are grouped by their ref code; claims and cold-email sign-ups are counted separately.</p>
        </section>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 12 }}>

        {/* WhatsApp */}
        <section aria-labelledby="cc-wa" style={card}>
          <CardHead title={`Booking WhatsApps · ${periodLabel}`} id="cc-wa" />
          {!data.whatsapp ? (
            <p style={small}>Not set up yet: run whatsapp-failures/1-run-in-supabase.sql to start the send log.</p>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <Stat n={data.whatsapp.sent.toLocaleString('en-IN')} label="sent" />
                <Stat n={data.whatsapp.sent ? `${Math.round((data.whatsapp.delivered / data.whatsapp.sent) * 1000) / 10}%` : '—'} label="delivered" />
                <Stat n={String(data.whatsapp.failed)} label="failed" color={data.whatsapp.failed ? C.red : undefined} />
                <Stat n={data.whatsapp.alertsOff === null ? '—' : String(data.whatsapp.alertsOff)} label="dentists turned off a network WhatsApp" />
              </div>
              {data.whatsapp.topErrors.length > 0 && (
                <p style={small}><b>Top Failure:</b> {data.whatsapp.topErrors[0].error} ({data.whatsapp.topErrors[0].n})</p>
              )}
            </>
          )}
        </section>

        {/* Money */}
        <section aria-labelledby="cc-money" style={card}>
          <CardHead title={`Money · ${new Date(data.generatedAt).toLocaleString('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' })}`} id="cc-money" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            <Row label="Paid Dentist Plans" value={inr(data.money.planPaise / 100)} />
            <Row label="Featured Event Listings" value={inr(data.money.eventRupees)} />
            <Row label="Total" value={inr(data.money.planPaise / 100 + data.money.eventRupees)} bold />
            <Row label="Last Month, Total" value={inr(data.money.lastMonthPlanPaise / 100 + data.money.lastMonthEventRupees)} muted />
            {data.money.refundsDue > 0 && <Row label="Event Refunds Due" value={String(data.money.refundsDue)} color={C.amber} />}
            <Row label="Paid Plans Expiring in 7 Days" value={String(data.money.expiringCount)} color={data.money.expiringCount ? C.amber : undefined} />
          </div>
          {data.money.expiring.length > 0 && (
            <p style={small}>{data.money.expiring.map(e => `${e.name} (${e.tier}, ${new Date(e.expires).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})`).join(', ')}</p>
          )}
        </section>

        {siteHealth}
      </div>

      {data.notes.length > 0 && <p style={small}>{data.notes.join(' ')}</p>}
    </div>
  )
}

function Cohort({ label, size, cells }: { label: string; size: number; cells: (number | null)[] }) {
  return (
    <>
      <span style={{ fontWeight: 600, alignSelf: 'center' }}>{label} <span style={{ color: C.muted, fontWeight: 500 }}>({size})</span></span>
      {cells.map((v, i) => <span key={i} style={heat(v)}>{v === null ? '' : `${v}%`}</span>)}
    </>
  )
}

function Stat({ n, label, color }: { n: string; label: string; color?: string }) {
  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color || C.text }}>{n}</div>
      <div style={{ fontSize: 12, color: C.muted }}>{label}</div>
    </div>
  )
}

function Row({ label, value, bold, muted, color }: { label: string; value: string; bold?: boolean; muted?: boolean; color?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderTop: bold ? '1px solid #F1F5F9' : undefined, paddingTop: bold ? 8 : 0 }}>
      <span style={{ color: muted ? C.muted : C.text, fontWeight: bold ? 700 : 400 }}>{label}</span>
      <b style={{ color: color || (muted ? C.muted : C.text), fontSize: bold ? 16 : 13, textAlign: 'right' }}>{value}</b>
    </div>
  )
}
