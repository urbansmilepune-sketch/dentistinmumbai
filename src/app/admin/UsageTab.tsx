'use client'

// Admin › Live & Usage (9 Dec 2026). Who is on dentistIN right now, when
// dentists are online, and every feature marked Popular / Some Use / Rarely
// Used / Stopped / Never Used. Data: /api/admin/ceo?view=usage. Refreshes
// every 30 seconds while open.

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TypeFilter, Usage, FeatureRow } from '@/lib/adminCeo'
import { DENTIST_TYPE_LABEL } from '@/lib/dentistType'
import { C, Card, ErrorBox, Loading, Segmented, TYPE_OPTIONS, ago, card, grid, num, pct } from './ceoUi'

type Where = 'all' | FeatureRow['where']
const WHERE: { id: Where; label: string }[] = [
  { id: 'all', label: 'Everywhere' }, { id: 'Clinic', label: 'Clinic Dashboard' }, { id: 'India', label: 'India Site' }, { id: 'App', label: 'App' },
]
const VERDICT: Record<FeatureRow['verdict'], { bg: string; color: string }> = {
  Popular: { bg: C.blueSoft, color: C.blueText },
  'Some Use': { bg: C.track, color: C.text },
  'Rarely Used': { bg: '#FDEFE4', color: C.orangeText },
  Stopped: { bg: '#FDEFE4', color: C.orangeText },
  'Never Used': { bg: C.navy, color: '#fff' },
}
const HOW: Record<FeatureRow['how'], string> = { 'Page views': 'Page views', 'Saved posts': 'Counted from saved posts', 'Page opens': 'Page opens (new tracking)' }

export default function UsageTab({ cityFilter }: { cityFilter: string | null }) {
  const [type, setType] = useState<TypeFilter>('all')
  const [where, setWhere] = useState<Where>('all')
  const [data, setData] = useState<Usage | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    const q = new URLSearchParams({ view: 'usage', type })
    if (cityFilter) q.set('city', cityFilter)
    fetch(`/api/admin/ceo?${q}`, { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not load'); setData(j); setError(null) })
      .catch(e => setError(e.message || 'Could not load'))
  }, [type, cityFilter])
  useEffect(() => {
    load()
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, 30_000)
    return () => clearInterval(t)
  }, [load])

  const features = useMemo(() => (data?.features || []).filter(f => where === 'all' || f.where === where), [data, where])
  const maxHour = Math.max(1, ...(data?.hours || [0]))
  const busy = useMemo(() => {
    if (!data) return ''
    const h = data.hours
    let best = 0, start = 0
    for (let i = 0; i < 24; i++) { const s = h[i] + h[(i + 1) % 24] + h[(i + 2) % 24]; if (s > best) { best = s; start = i } }
    const f = (x: number) => new Date(Date.UTC(2026, 0, 1, x % 24)).toLocaleTimeString('en-IN', { hour: 'numeric', timeZone: 'UTC' })
    return best ? `Busiest around ${f(start)} to ${f(start + 3)}.` : ''
  }, [data])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Live &amp; Usage</h1>
          <div style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>Who is on dentistIN right now, what they use, and what nobody uses. Website + app.</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Segmented label="Where" value={where} options={WHERE} onChange={setWhere} dark />
          <Segmented label="Dentist type" value={type} options={TYPE_OPTIONS} onChange={setType} />
        </div>
      </header>

      {error && <ErrorBox msg={error} retry={load} />}
      {!data && !error && <Loading what="live numbers" />}

      {data && (
        <>
          {!data.trackingReady && (
            <div style={{ ...card, background: C.orangeSoft, borderColor: '#F6CDAE', fontSize: 14 }}>
              <b>Live Now, minutes and India-site / app page use start after one setup step:</b> run <code>ceo-admin/1-run-in-supabase.sql</code> in Supabase. Everything else below is already real.
            </div>
          )}

          <section style={grid(190)}>
            <div style={{ ...card, background: C.navy, color: '#fff', border: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#93C5FD', display: 'flex', gap: 6, alignItems: 'center' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: C.orange }} />LIVE NOW</div>
              <div style={{ fontSize: 30, fontWeight: 800, marginTop: 4 }}>{data.liveNow == null ? '—' : num(data.liveNow)}</div>
              <div style={{ fontSize: 12, color: '#CBD5E1' }}>Online in the last 5 minutes</div>
            </div>
            <Stat label="Active Today" value={num(data.activeToday)} note="Website, app or posted" />
            <Stat label="Active 7 Days" value={num(data.active7)} note={`${pct(data.active7, data.total)} of ${num(data.total)}`} />
            <Stat label="Active 30 Days" value={num(data.active30)} note={`${pct(data.active30, data.total)} of ${num(data.total)}`} />
            <Stat label="Minutes Per Active Dentist" value={data.minutesPerActive7 == null ? '—' : `${data.minutesPerActive7} min`} note="Last 7 days · goal 70 a week" />
          </section>

          <div style={grid(420)}>
            <Card title="Right Now" note="Seen in the last 30 minutes. Updates every 30 seconds. Tap a name for their full view.">
              {data.live.length === 0 && <p style={{ margin: 0, fontSize: 14, color: C.faint }}>{data.trackingReady ? 'Nobody in the last 30 minutes.' : 'Starts after the setup step above.'}</p>}
              {data.live.map(l => {
                const fresh = Date.now() - Date.parse(l.lastSeen) < 5 * 60_000
                return (
                  <a key={l.id} href={`/admin/dentists/${l.id}`} style={{ display: 'grid', gridTemplateColumns: '10px 1fr auto', gap: 10, alignItems: 'center', padding: '10px 0', borderTop: `1px solid ${C.track}`, color: C.text, textDecoration: 'none' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: fresh ? C.orange : '#CBD5E1' }} />
                    <span><span style={{ display: 'block', fontWeight: 600, fontSize: 14 }}>{l.name}</span><span style={{ display: 'block', fontSize: 12, color: C.faint }}>{DENTIST_TYPE_LABEL[l.type]} · {l.page}</span></span>
                    <span style={{ fontSize: 12, color: C.muted, textAlign: 'right' }}>{l.surface === 'india' ? 'India Site' : l.surface === 'app' ? 'App' : 'Clinic Dashboard'}<br />{ago(l.lastSeen)}</span>
                  </a>
                )
              })}
            </Card>

            <Card title="When Dentists Are Online" note={`Last 30 days, India time. ${busy} Send WhatsApp nudges just before.`}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gap: 3, alignItems: 'end', height: 150 }}>
                {data.hours.map((n, i) => (
                  <div key={i} title={`${i}:00 · ${n}`} style={{ height: `${Math.max(2, (n / maxHour) * 150)}px`, background: n >= maxHour * 0.6 ? C.blue : '#BFD6FB', borderRadius: '4px 4px 0 0' }} />
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', fontSize: 11, color: C.faint, marginTop: 6 }}><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span></div>
              <div style={{ ...grid(150), marginTop: 14, fontSize: 13 }}>
                <div style={{ background: C.soft, borderRadius: 10, padding: '10px 12px' }}><b>Clinic Dashboard</b><div style={{ color: C.muted }}>{num(data.surfaces.clinicEver)} dentists ever · {num(data.surfaces.clinicLogins7)} logins this week</div></div>
                <div style={{ background: C.soft, borderRadius: 10, padding: '10px 12px' }}><b>India Site</b><div style={{ color: C.muted }}>{num(data.surfaces.indiaEver)} dentists ever · {num(data.surfaces.indiaVisits7)} visit days this week</div></div>
                <div style={{ background: C.soft, borderRadius: 10, padding: '10px 12px' }}><b>App</b><div style={{ color: C.muted }}>{num(data.surfaces.appInstalls)} installs · {num(data.surfaces.appOpened7)} opened this week</div></div>
              </div>
            </Card>
          </div>

          <section style={{ ...card, padding: 0, overflowX: 'auto' }}>
            <div style={{ padding: '18px 18px 8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Feature Usage: Used vs Never Used</h2>
              <span style={{ fontSize: 13, color: C.faint }}>Popular = 10+ dentists in 30 days · Stopped = used before, not in 30 days</span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
              <thead><tr>{['Feature', 'Where', 'Uses 7 Days', 'Uses 30 Days', 'Dentists 30 Days', 'Dentists Ever', 'Last Used', 'Verdict', 'How We Know'].map(h => <th key={h} style={{ fontSize: 12, color: C.muted, fontWeight: 600, textAlign: 'left', padding: '10px 12px', background: C.soft, whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead>
              <tbody>
                {features.map(f => (
                  <tr key={`${f.where}-${f.name}`}>
                    <td style={td}><b style={{ fontWeight: 600 }}>{f.name}</b></td>
                    <td style={td}>{f.where === 'Clinic' ? 'Clinic Dashboard' : f.where === 'India' ? 'India Site' : 'App'}</td>
                    <td style={td}>{num(f.uses7)}</td>
                    <td style={td}>{num(f.uses30)}</td>
                    <td style={td}>{num(f.dentists30)}</td>
                    <td style={td}>{num(f.dentistsEver)}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{f.last ? ago(f.last) : 'Never'}</td>
                    <td style={td}><span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 99, fontSize: 12, fontWeight: 700, background: VERDICT[f.verdict].bg, color: VERDICT[f.verdict].color, whiteSpace: 'nowrap' }}>{f.verdict}</span></td>
                    <td style={{ ...td, fontSize: 12, color: C.muted }}>{HOW[f.how]}</td>
                  </tr>
                ))}
                {features.length === 0 && <tr><td colSpan={9} style={{ ...td, textAlign: 'center', color: C.faint, padding: 30 }}>{where === 'App' ? 'App screens show here once the next app build is installed.' : 'Nothing here yet.'}</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}

const td = { fontSize: 13, padding: '10px 12px', borderTop: `1px solid ${C.track}`, verticalAlign: 'middle' as const }

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div style={card}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{label}</div>
      <div style={{ fontSize: 30, fontWeight: 800, marginTop: 4 }}>{value}</div>
      <div style={{ fontSize: 12, color: C.faint }}>{note}</div>
    </div>
  )
}
