'use client'

// Admin › Week-12 Dentists (6 Dec 2026). The monetisation gate number and
// the four things that drive it: week-one value, fresh feed items, reply
// speed and invites. All numbers come from /api/admin/week12
// (src/lib/adminWeek12.ts); this file only draws.

import { useEffect, useState } from 'react'
import { GATE_TARGET, PROFILE_TYPES, type Counts, type Week12Report } from '@/lib/adminWeek12'

const C = { text: '#0F172A', muted: '#475569', border: '#E2E8F0', soft: '#F8FAFC', blue: '#0B6FB8', green: '#15803D', amber: '#B45309' }
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }
const h2: React.CSSProperties = { margin: 0, fontSize: 16, fontWeight: 800, color: C.text }
const small: React.CSSProperties = { margin: 0, fontSize: 12, color: C.muted, lineHeight: 1.5 }
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }

const num = (v: number) => Math.round(v).toLocaleString('en-IN')
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—')
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const minutesText = (m: number | null) => (m == null ? '—' : m < 60 ? `${m} min` : m < 1440 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} days`)

type Metric = 'week12' | 'activeNow' | 'installed' | 'profiles'
const METRICS: { id: Metric; label: string }[] = [
  { id: 'week12', label: 'Week-12 Active' },
  { id: 'activeNow', label: 'Active Now' },
  { id: 'installed', label: 'Installed App' },
  { id: 'profiles', label: 'All Profiles' },
]

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div style={{ background: C.soft, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 22, fontWeight: 800, color: C.text }}>{value}</span>
      {note && <span style={{ fontSize: 11, color: C.muted }}>{note}</span>}
    </div>
  )
}

function Bars({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  if (!rows.length) return <p style={small}>No data yet.</p>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {rows.map(r => (
        <div key={r.label} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 70px', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span style={{ color: C.muted }}>{r.label}</span>
          <span style={{ background: '#EFF6FF', borderRadius: 6, height: 12, overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${(r.value / max) * 100}%`, background: C.blue, borderRadius: 6 }} />
          </span>
          <span style={{ textAlign: 'right', color: C.text, fontWeight: 700 }}>{r.note ?? num(r.value)}</span>
        </div>
      ))}
    </div>
  )
}

export default function Week12Tab() {
  const [data, setData] = useState<Week12Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [metric, setMetric] = useState<Metric>('week12')

  useEffect(() => {
    let live = true
    fetch('/api/admin/week12')
      .then(async res => {
        const body = await res.json()
        if (!res.ok) throw new Error(body?.error || 'Could not load')
        if (live) setData(body as Week12Report)
      })
      .catch(e => { if (live) setError((e as Error).message || 'Could not load') })
    return () => { live = false }
  }, [])

  if (error) return <div style={{ ...card, background: '#FEE2E2', color: '#991B1B' }}>{error}</div>
  if (!data) return <div style={card}>Loading…</div>

  const { total, rule, usage, week1, invites } = data
  const gatePct = Math.min(100, (total.week12 / GATE_TARGET) * 100)
  const pick = (c: Counts) => (metric === 'week12' ? c.week12 : metric === 'activeNow' ? c.activeNow : metric === 'installed' ? c.installed : c.profiles)
  const feedDays = data.feed
  const feedAvg = feedDays.length ? feedDays.reduce((s, f) => s + f.items, 0) / 14 : 0
  const caseR = data.replies.find(r => r.kind === 'case')
  const qR = data.replies.find(r => r.kind === 'question')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 980 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: C.text }}>Week-12 Dentists</h2>
        <p style={{ ...small, fontSize: 13, marginTop: 4 }}>
          Monetisation starts at {num(GATE_TARGET)} week-12 dentists across India. A week-12 dentist installed the app {rule.weeks}+ weeks ago and, in the last 7 days, opened it on {rule.minDays}+ days and spent {rule.minMinutes}+ minutes a day on average.
        </p>
      </div>

      {!data.sqlRun && <div style={{ ...card, background: '#FEF3C7' }}>Run week12-tracking/1-run-in-supabase.sql in Supabase to start counting.</div>}
      {data.sqlRun && usage.withMinutes === 0 && (
        <div style={{ ...card, background: '#FEF3C7', gap: 4 }}>
          <strong style={{ fontSize: 14 }}>Minutes Start With The Next App Build</strong>
          <span style={{ fontSize: 13, color: C.muted }}>Install dates and days opened count from today on every app version. Minutes in the app only come from the next app build, so the week-12 number stays at 0 until dentists have that build.</span>
        </div>
      )}

      {/* The gate */}
      <section style={card} aria-labelledby="w12-gate">
        <h2 id="w12-gate" style={h2}>Monetisation Gate</h2>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 34, fontWeight: 800, color: C.text }}>{num(total.week12)}</span>
          <span style={{ fontSize: 14, color: C.muted }}>of {num(GATE_TARGET)} week-12 dentists</span>
        </div>
        <div style={{ background: '#EFF6FF', borderRadius: 999, height: 12, overflow: 'hidden' }}>
          <div style={{ width: `${Math.max(gatePct, total.week12 > 0 ? 1 : 0)}%`, height: '100%', background: C.green }} />
        </div>
        <div style={grid}>
          <Stat label="All Profiles" value={num(total.profiles)} />
          <Stat label="Installed App" value={num(total.installed)} note={pct(total.installed, total.profiles) + ' of profiles'} />
          <Stat label="Installed 12+ Weeks Ago" value={num(total.past12)} />
          <Stat label="Active Now" value={num(total.activeNow)} note="Meets the minutes rule, any install date" />
        </div>
      </section>

      {/* Split by type and state */}
      <section style={card} aria-labelledby="w12-split">
        <h2 id="w12-split" style={h2}>By Profile Type And State</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {METRICS.map(m => (
            <button key={m.id} type="button" onClick={() => setMetric(m.id)}
              style={{ minHeight: 34, padding: '0 12px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                border: `1px solid ${metric === m.id ? C.blue : C.border}`, background: metric === m.id ? C.blue : '#fff', color: metric === m.id ? '#fff' : C.text }}>
              {m.label}
            </button>
          ))}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: C.muted }}>
                <th style={{ padding: '6px 4px', fontWeight: 700 }}>State</th>
                {PROFILE_TYPES.map(t => <th key={t} style={{ padding: '6px 4px', fontWeight: 700, textAlign: 'right' }}>{t}</th>)}
                <th style={{ padding: '6px 4px', fontWeight: 700, textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ background: C.soft, fontWeight: 800 }}>
                <td style={{ padding: '6px 4px' }}>All India</td>
                {PROFILE_TYPES.map(t => <td key={t} style={{ padding: '6px 4px', textAlign: 'right' }}>{num(pick(data.byType[t]))}</td>)}
                <td style={{ padding: '6px 4px', textAlign: 'right' }}>{num(pick(total))}</td>
              </tr>
              {data.states.filter(s => s.total.profiles > 0).map(s => (
                <tr key={s.state} style={{ borderTop: `1px solid ${C.border}` }}>
                  <td style={{ padding: '6px 4px' }}>{s.state}</td>
                  {PROFILE_TYPES.map(t => <td key={t} style={{ padding: '6px 4px', textAlign: 'right', color: pick(s.byType[t]) ? C.text : '#94A3B8' }}>{num(pick(s.byType[t]))}</td>)}
                  <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 700 }}>{num(pick(s.total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={small}>State comes from the dentist&apos;s city, or their dental council state when they have no city (students, no clinic yet).</p>
      </section>

      {/* Time in the app */}
      <section style={card} aria-labelledby="w12-usage">
        <h2 id="w12-usage" style={h2}>Time In The App (Last 7 Days)</h2>
        <div style={grid}>
          <Stat label="Dentists Who Opened" value={num(usage.opened)} />
          <Stat label="Minutes A Day" value={usage.withMinutes ? String(usage.avgMinutesPerDay) : '—'} note="Average, on days they opened it" />
          <Stat label="Opened 4+ Days" value={num(usage.days4to6 + usage.days7)} note={pct(usage.days4to6 + usage.days7, usage.opened) + ' of those who opened'} />
          <Stat label="Opened Every Day" value={num(usage.days7)} />
        </div>
        <p style={{ ...small, fontWeight: 700, color: C.text }}>Days Opened Per Week</p>
        <Bars rows={[
          { label: '1 day', value: usage.days1 }, { label: '2-3 days', value: usage.days2to3 },
          { label: '4-6 days', value: usage.days4to6 }, { label: '7 days', value: usage.days7 },
        ]} />
        <p style={{ ...small, fontWeight: 700, color: C.text }}>Dentists In The App Each Day</p>
        <Bars rows={data.daily.map(d => ({ label: dayLabel(d.day), value: d.dentists, note: `${num(d.dentists)} · ${num(d.minutes)} min` }))} />
        <p style={{ ...small, fontWeight: 700, color: C.text }}>New Installs Per Week</p>
        <Bars rows={data.installsByWeek.map(w => ({ label: dayLabel(w.week), value: w.installs }))} />
      </section>

      {/* Week one */}
      <section style={card} aria-labelledby="w12-week1">
        <h2 id="w12-week1" style={h2}>First Week After Install</h2>
        <p style={small}>Dentists who installed 1 to 13 weeks ago ({num(week1.cohort)}). What they did in their first 7 days. Goal: 60% activated.</p>
        <div style={grid}>
          <Stat label="Activated" value={pct(week1.activated, week1.cohort)} note="Followed 3+ and liked, commented or posted" />
          <Stat label="Verified" value={pct(week1.verified, week1.cohort)} />
          <Stat label="Following" value={String(week1.avgFollows)} note={`Average. ${pct(week1.followed3, week1.cohort)} follow 3+`} />
          <Stat label="First Like" value={pct(week1.liked, week1.cohort)} />
          <Stat label="First Comment" value={pct(week1.commented, week1.cohort)} />
          <Stat label="First Post" value={pct(week1.posted, week1.cohort)} note="Case or post" />
        </div>
      </section>

      {/* Replies */}
      <section style={card} aria-labelledby="w12-replies">
        <h2 id="w12-replies" style={h2}>Time To First Reply (Last 30 Days)</h2>
        <p style={small}>First reply from another dentist. Goal: 70% within 2 hours.</p>
        <div style={grid}>
          <Stat label="Cases Replied In 2 Hours" value={pct(caseR?.within2h ?? 0, caseR?.items ?? 0)} note={`${num(caseR?.replied ?? 0)} of ${num(caseR?.items ?? 0)} cases got a reply`} />
          <Stat label="Case Reply Time" value={minutesText(caseR?.medianMinutes ?? null)} note="Middle value" />
          <Stat label="Questions Replied In 2 Hours" value={pct(qR?.within2h ?? 0, qR?.items ?? 0)} note={`${num(qR?.replied ?? 0)} of ${num(qR?.items ?? 0)} questions got a reply`} />
          <Stat label="Question Reply Time" value={minutesText(qR?.medianMinutes ?? null)} note="Middle value" />
        </div>
      </section>

      {/* Feed */}
      <section style={card} aria-labelledby="w12-feed">
        <h2 id="w12-feed" style={h2}>New Feed Items Per Day</h2>
        <p style={small}>Every dentist sees the same feed today, so this is also the new items per dentist per day. Goal: 5+ a day. Last 14 days average: <strong>{feedAvg.toFixed(1)}</strong>.</p>
        <Bars rows={feedDays.map(f => ({ label: dayLabel(f.day), value: f.items, note: `${f.items} (${f.cases}c ${f.posts}p ${f.recs}r)` }))} />
        <p style={small}>c = cases, p = posts and questions, r = recommendations.</p>
      </section>

      {/* Invites */}
      <section style={card} aria-labelledby="w12-invites">
        <h2 id="w12-invites" style={h2}>Invites (Last 30 Days)</h2>
        <div style={grid}>
          <Stat label="Invites Sent" value={num(invites.sent)} note={`By ${num(invites.senders)} dentists`} />
          <Stat label="Invites Accepted" value={num(invites.accepted)} note="Joined with a dentist's invite link" />
          <Stat label="Accepted Per App Dentist" value={invites.appDentists30d ? (invites.accepted / invites.appDentists30d).toFixed(2) : '—'} note={`Goal 0.3. ${num(invites.appDentists30d)} dentists used the app`} />
        </div>
      </section>

      {data.generatedAt && <p style={small}>Counted {new Date(data.generatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}. Dates are India time.</p>}
    </div>
  )
}
