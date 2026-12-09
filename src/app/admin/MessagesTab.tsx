'use client'

// Admin > Messages (9 Dec 2026). One place to message dentists on WhatsApp,
// Email and SMS from ready templates. Replaces the old Communications tab;
// Outreach (prospects not yet on dentistIN) lives here as its own sub-tab.
// Engine + rules: src/lib/adminMessages.ts.

import { Fragment, useEffect, useMemo, useState } from 'react'
import OutreachTab from './OutreachTab'

type Channel = 'whatsapp' | 'email' | 'sms'
type Mode = 'one' | 'all' | 'selected' | 'filter'
type View = 'send' | 'log' | 'templates' | 'prospects'

interface Field { key: string; label: string; placeholder: string; long?: boolean }
interface Tpl {
  id: string; label: string; group: string; kind: 'account' | 'promo'; hint: string; fields: Field[]
  whatsapp: { name: string; category: string; body: string; values: string[] } | null
  email: { subject: string; body: string; cta: string; ctaLink: string }
  sms: { text: string; values: string[] } | null
  settings: { whatsapp_live: boolean; sms_template_id: string | null }
  status: Record<Channel, { ok: boolean; why: string }>
}
interface Campaign {
  id: string; created_at: string; created_by: string; template_label: string; channels: string[]
  audience_label: string; kind: string; recipient_count: number; cost_estimate: number | null
  send_after: string; status: string; is_test: boolean
  counts: Record<string, Record<string, number>>
}
interface Data {
  tablesReady: boolean
  templates: Tpl[]
  dentists: { id: string; name: string | null; clinic_name: string | null; city: string | null }[]
  counts: {
    total: number
    cities: { slug: string; name: string; n: number }[]
    genders: Record<string, number>
    types: Record<string, number>
    smart: Record<string, number | null>
    smartLabels: Record<string, string>
  }
  campaigns: Campaign[]
  legacy: { id: string; mode: string; subject: string; recipient_count: number; failed_count: number; created_at: string }[]
}
interface Preview {
  total: number
  perChannel: Record<string, { send: number; skip: number }>
  skipReasons: Record<string, number>
  blocked: Record<string, string>
  cost: number
  samples: { name: string | null; city: string; whatsapp: string | null; email: { subject: string; body: string; cta: string; ctaLink: string }; sms: string | null }[]
  recipients: { id: string; name: string | null; clinic_name: string | null; city: string }[]
  waitsUntil: string | null
}

const C = { blue: '#1877F2', orange: '#EF8232', ink: '#0F172A', grey: '#475569', line: '#E2E8F0', soft: '#F8FAFC' }
const CH_LABEL: Record<Channel, string> = { whatsapp: 'WhatsApp', email: 'Email', sms: 'SMS' }
const GENDERS: [string, string][] = [['female', 'Female'], ['male', 'Male'], ['other', 'Other'], ['unset', 'Not Set']]
const TYPES: [string, string][] = [['practising', 'Practising'], ['no_clinic', 'No Clinic Yet'], ['student', 'Student']]

const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }
const stepLabel: React.CSSProperties = { fontSize: 12, fontWeight: 700, color: '#64748B', letterSpacing: '.06em', marginBottom: 12 }
const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #CBD5E1', borderRadius: 10, fontSize: 14, fontFamily: 'inherit' }
const btn = (primary = false, disabled = false): React.CSSProperties => ({
  padding: '11px 16px', borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer',
  border: primary ? 'none' : '1px solid #CBD5E1', background: primary ? (disabled ? '#93C5FD' : C.blue) : '#fff', color: primary ? '#fff' : C.ink,
})
const chip = (on: boolean): React.CSSProperties => ({
  padding: '7px 11px', borderRadius: 8, fontSize: 13, cursor: 'pointer', fontWeight: on ? 700 : 500,
  border: on ? `1.5px solid ${C.blue}` : '1px solid #E2E8F0', background: on ? '#EFF6FF' : '#F1F5F9', color: on ? '#0F5BC4' : '#334155',
})

function fmtWhen(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
}
function isLater(iso: string) { return new Date(iso).getTime() > Date.now() + 60000 }
function toggle<T>(set: T[], v: T): T[] { return set.includes(v) ? set.filter(x => x !== v) : [...set, v] }

export default function MessagesTab({ initialView = 'send' }: { initialView?: View }) {
  const [view, setView] = useState<View>(initialView)
  const [data, setData] = useState<Data | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)

  async function load() {
    try {
      const res = await fetch('/api/admin/messages', { cache: 'no-store' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) setLoadErr(j?.error || 'Could not load')
      else { setData(j); setLoadErr(null) }
    } catch { setLoadErr('Network error') }
  }
  useEffect(() => { load() }, [])

  const tabs: [View, string][] = [['send', 'Send to Dentists'], ['log', 'Send Log'], ['templates', 'Templates'], ['prospects', 'Prospects (Outreach)']]

  return (
    <div style={{ fontFamily: 'inherit', color: C.ink }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Messages</h2>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: C.grey }}>WhatsApp, Email and SMS to dentists from ready templates.</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
        {tabs.map(([v, l]) => (
          <button key={v} onClick={() => setView(v)} style={{ ...chip(view === v), padding: '9px 14px', fontSize: 14 }}>{l}</button>
        ))}
      </div>
      {data && !data.tablesReady && view !== 'prospects' && (
        <div style={{ ...card, background: '#FFF7ED', borderColor: '#FED7AA', marginBottom: 16, fontSize: 14, color: '#7C2D12' }}>
          One-time setup: run <b>admin-messages/1-run-in-supabase.sql</b> in Supabase SQL Editor. Until then nothing can be sent or logged.
        </div>
      )}
      {loadErr && <div style={{ ...card, color: '#B91C1C', marginBottom: 16 }}>{loadErr} <button onClick={load} style={btn()}>Retry</button></div>}
      {!data && !loadErr && view !== 'prospects' && <div style={{ ...card, color: C.grey }}>Loading…</div>}
      {data && view === 'send' && <SendView data={data} onSent={() => { load(); setView('log') }} />}
      {data && view === 'log' && <LogView data={data} reload={load} />}
      {data && view === 'templates' && <TemplatesView data={data} reload={load} />}
      {view === 'prospects' && <OutreachTab />}
    </div>
  )
}

// ── Send ────────────────────────────────────────────────────────────────

function SendView({ data, onSent }: { data: Data; onSent: () => void }) {
  const [tplId, setTplId] = useState(data.templates[1]?.id || data.templates[0]?.id)
  const tpl = data.templates.find(t => t.id === tplId) || data.templates[0]
  const [fields, setFields] = useState<Record<string, string>>({})
  const [mode, setMode] = useState<Mode>('filter')
  const [ids, setIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [cities, setCities] = useState<string[]>([])
  const [genders, setGenders] = useState<string[]>([])
  const [types, setTypes] = useState<string[]>([])
  const [smart, setSmart] = useState<string[]>([])
  const [channels, setChannels] = useState<Channel[]>(['whatsapp', 'email'])
  const [previewState, setPreviewState] = useState<{ key: string; p: Preview } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [testPhone, setTestPhone] = useState('')
  const [scheduleAt, setScheduleAt] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [showAllCities, setShowAllCities] = useState(false)

  const usableChannels = channels.filter(c => tpl.status[c].ok)
  const audience = { mode, ids, cities, genders, types, smart }
  const payload = { templateId: tpl.id, fields, audience, channels: usableChannels }
  // Any change to the payload makes the old preview stale.
  const payloadKey = JSON.stringify(payload)
  const preview = previewState && previewState.key === payloadKey ? previewState.p : null

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    return data.dentists.filter(d => `${d.name} ${d.clinic_name} ${d.city}`.toLowerCase().includes(q)).slice(0, 12)
  }, [search, data.dentists])
  const nameOf = (id: string) => { const d = data.dentists.find(x => x.id === id); return d ? `${d.name || 'Dentist'}${d.city ? ` · ${d.city}` : ''}` : id }

  async function call(path: string, body: unknown) {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j?.error || 'Something went wrong')
    return j
  }
  async function doPreview() {
    setBusy('preview'); setMsg(null)
    try { setPreviewState({ key: payloadKey, p: await call('/api/admin/messages/preview', payload) }) }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    setBusy(null)
  }
  async function doTest() {
    setBusy('test'); setMsg(null)
    try {
      const r = await call('/api/admin/messages/send', { ...payload, test: { phone: testPhone } })
      setMsg({ ok: r.failedNow === 0, text: r.failedNow ? `Test: ${r.sentNow} sent, ${r.failedNow} failed. See Send Log for the reason.` : `Test sent to you (${r.sentNow}). Check your phone and email.` })
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    setBusy(null)
  }
  async function doSend() {
    setBusy('send'); setMsg(null)
    try {
      const r = await call('/api/admin/messages/send', { ...payload, confirmCount: Number(confirmText), scheduleAt: scheduleAt ? new Date(scheduleAt).toISOString() : undefined })
      setConfirmOpen(false); setConfirmText('')
      const later = isLater(r.sendAfter)
      setMsg({ ok: true, text: later ? `Queued ${r.queued} messages. They start ${fmtWhen(r.sendAfter)} IST.` : `Started: ${r.sentNow} sent so far, ${r.queued - r.sentNow - r.failedNow} still going out, ${r.skipped} skipped.` })
      setTimeout(onSent, 1500)
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    setBusy(null)
  }

  const groups = ['Account', 'Announcements']
  const cityList = showAllCities ? data.counts.cities : data.counts.cities.slice(0, 6)
  const needsConfirm = (preview?.total ?? 0) > 20

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
      {/* Step 1: template */}
      <div style={{ ...card, flex: '1 1 260px', maxWidth: 320 }}>
        <div style={stepLabel}>STEP 1 · PICK A TEMPLATE</div>
        {groups.map(g => (
          <div key={g} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, margin: '4px 0 8px' }}>{g}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {data.templates.filter(t => t.group === g).map(t => (
                <button key={t.id} onClick={() => { setTplId(t.id); setFields({}) }} style={{
                  textAlign: 'left', padding: '9px 11px', borderRadius: 10, fontSize: 14, cursor: 'pointer', color: C.ink,
                  border: t.id === tpl.id ? `2px solid ${C.blue}` : `1px solid ${C.line}`, background: t.id === tpl.id ? '#EFF6FF' : '#fff', fontWeight: t.id === tpl.id ? 700 : 500,
                }}>
                  {t.label}
                  <span style={{ display: 'block', fontSize: 11, color: '#64748B', fontWeight: 500, marginTop: 2 }}>
                    {(['whatsapp', 'email', 'sms'] as Channel[]).filter(c => t.status[c].ok).map(c => CH_LABEL[c]).join(' · ') || 'No channel ready'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div style={{ flex: '999 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Step 2: audience */}
        <div style={card}>
          <div style={stepLabel}>STEP 2 · WHO GETS IT</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {([['one', 'One Dentist'], ['all', `All Dentists (${data.counts.total})`], ['selected', 'Selected Group'], ['filter', 'Filter']] as [Mode, string][]).map(([m, l]) => (
              <button key={m} onClick={() => setMode(m)} style={{ ...chip(mode === m), borderRadius: 999, padding: '8px 14px', fontSize: 14 }}>{l}</button>
            ))}
          </div>

          {(mode === 'one' || mode === 'selected') && (
            <div style={{ marginTop: 14 }}>
              <input aria-label="Search dentists" placeholder="Search by name, clinic or city" value={search} onChange={e => setSearch(e.target.value)} style={input} />
              {matches.length > 0 && (
                <div style={{ border: `1px solid ${C.line}`, borderRadius: 10, marginTop: 6, maxHeight: 260, overflowY: 'auto' }}>
                  {matches.map(d => (
                    <button key={d.id} onClick={() => { setIds(mode === 'one' ? [d.id] : Array.from(new Set([...ids, d.id]))); if (mode === 'one') setSearch('') }}
                      style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${C.line}`, background: ids.includes(d.id) ? '#EFF6FF' : '#fff', fontSize: 14, cursor: 'pointer', color: C.ink }}>
                      {d.name || 'Dentist'} <span style={{ color: '#64748B' }}>· {d.clinic_name || '-'} · {d.city || '-'}</span>
                    </button>
                  ))}
                </div>
              )}
              {ids.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {(mode === 'one' ? ids.slice(0, 1) : ids).map(id => (
                    <button key={id} onClick={() => setIds(ids.filter(x => x !== id))} style={chip(true)} aria-label={`Remove ${nameOf(id)}`}>{nameOf(id)} ×</button>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'filter' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginTop: 14 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>City</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {cityList.map(c => <button key={c.slug} onClick={() => setCities(toggle(cities, c.slug))} style={chip(cities.includes(c.slug))}>{c.name} {c.n}</button>)}
                  {data.counts.cities.length > 6 && <button onClick={() => setShowAllCities(!showAllCities)} style={chip(false)}>{showAllCities ? 'Fewer' : `+${data.counts.cities.length - 6} more`}</button>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Gender</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {GENDERS.map(([k, l]) => <button key={k} onClick={() => setGenders(toggle(genders, k))} style={chip(genders.includes(k))}>{l} {data.counts.genders[k] ?? 0}</button>)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Dentist Type</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {TYPES.map(([k, l]) => <button key={k} onClick={() => setTypes(toggle(types, k))} style={chip(types.includes(k))}>{l} {data.counts.types[k] ?? 0}</button>)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Smart Filters</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {Object.entries(data.counts.smartLabels).map(([k, l]) => (
                    <button key={k} onClick={() => setSmart(toggle(smart, k))} style={chip(smart.includes(k))}>{l}{data.counts.smart[k] != null ? ` ${data.counts.smart[k]}` : ''}</button>
                  ))}
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1', fontSize: 13, color: C.grey }}>Nothing ticked in a row means &ldquo;any&rdquo;. Rows combine: Pune + Female = female dentists in Pune.</div>
            </div>
          )}
        </div>

        {/* Step 3: fields + channels */}
        <div style={card}>
          <div style={stepLabel}>STEP 3 · DETAILS + CHANNELS</div>
          <div style={{ fontSize: 13, color: C.grey, marginBottom: 12 }}>{tpl.hint}</div>
          {tpl.fields.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 14 }}>
              {tpl.fields.map(f => (
                <label key={f.key} style={{ display: 'block', fontSize: 13, fontWeight: 600, gridColumn: f.long ? '1 / -1' : undefined }}>
                  {f.label}
                  {f.long
                    ? <textarea value={fields[f.key] || ''} onChange={e => setFields({ ...fields, [f.key]: e.target.value })} placeholder={f.placeholder} rows={6} style={{ ...input, marginTop: 6, resize: 'vertical' }} />
                    : <input value={fields[f.key] || ''} onChange={e => setFields({ ...fields, [f.key]: e.target.value })} placeholder={f.placeholder} style={{ ...input, marginTop: 6 }} />}
                </label>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {(['whatsapp', 'email', 'sms'] as Channel[]).map(c => {
              const st = tpl.status[c]
              const on = channels.includes(c) && st.ok
              return (
                <label key={c} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '10px 14px', borderRadius: 10, fontSize: 14, fontWeight: 600, border: on ? `2px solid ${C.blue}` : '1px solid #CBD5E1', color: st.ok ? C.ink : '#64748B', cursor: st.ok ? 'pointer' : 'not-allowed' }}>
                  <input type="checkbox" checked={on} disabled={!st.ok} onChange={() => setChannels(toggle(channels, c))} />
                  {CH_LABEL[c]}{!st.ok && <span style={{ fontWeight: 500, fontSize: 12 }}>· {st.why}</span>}
                </label>
              )
            })}
          </div>
          <div style={{ marginTop: 14 }}>
            <button onClick={doPreview} disabled={!!busy || !usableChannels.length} style={btn(true, !!busy || !usableChannels.length)}>{busy === 'preview' ? 'Checking…' : 'Preview'}</button>
          </div>

          {preview && (
            <div style={{ marginTop: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                {preview.samples.slice(0, 1).map((s, i) => (
                  <div key={i} style={{ display: 'contents' }}>
                    {s.whatsapp && usableChannels.includes('whatsapp') && (
                      <div style={{ background: '#E7F0E4', borderRadius: 12, padding: 14 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>WhatsApp · {s.name}</div>
                        <div style={{ marginTop: 8, background: '#fff', borderRadius: 10, padding: 12, fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{s.whatsapp}</div>
                      </div>
                    )}
                    {usableChannels.includes('email') && (
                      <div style={{ background: C.soft, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>Email · {s.name}</div>
                        <div style={{ marginTop: 8, fontSize: 14, fontWeight: 700 }}>{s.email.subject}</div>
                        <div style={{ marginTop: 6, fontSize: 14, lineHeight: 1.5, color: '#334155', whiteSpace: 'pre-wrap' }}>{s.email.body}</div>
                        {/^https?:\/\//.test(s.email.ctaLink) && <div style={{ marginTop: 8, color: C.blue, fontWeight: 700, fontSize: 14 }}>{s.email.cta} →</div>}
                      </div>
                    )}
                    {s.sms && usableChannels.includes('sms') && (
                      <div style={{ background: C.soft, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>SMS · {s.name}</div>
                        <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.5 }}>{s.sms}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {preview.samples.length === 0 && <div style={{ fontSize: 14, color: '#B91C1C' }}>No dentists match these filters.</div>}
              <details style={{ marginTop: 12, fontSize: 14 }}>
                <summary style={{ cursor: 'pointer', color: C.blue, fontWeight: 600 }}>See all {preview.total} dentists</summary>
                <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 8, border: `1px solid ${C.line}`, borderRadius: 10 }}>
                  {preview.recipients.map(r => <div key={r.id} style={{ padding: '7px 12px', borderBottom: `1px solid ${C.line}` }}>{r.name || 'Dentist'} <span style={{ color: '#64748B' }}>· {r.clinic_name || '-'} · {r.city}</span></div>)}
                </div>
              </details>
            </div>
          )}
        </div>
      </div>

      {/* Step 4: review + send */}
      <div style={{ ...card, flex: '1 1 260px', maxWidth: 330 }}>
        <div style={stepLabel}>STEP 4 · REVIEW + SEND</div>
        {!preview && <div style={{ fontSize: 14, color: C.grey }}>Press Preview to see how many dentists get it, what is skipped and the cost.</div>}
        {preview && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: C.grey }}>Matching dentists</span><b>{preview.total}</b></div>
            {Object.entries(preview.perChannel).map(([c, v]) => (
              <div key={c} style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: C.grey }}>{CH_LABEL[c as Channel]} to send</span><b>{v.send}</b></div>
            ))}
            {Object.entries(preview.skipReasons).map(([r, n]) => (
              <div key={r} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: '#64748B' }}>Skipped · {r}</span><span>{n}</span></div>
            ))}
            <div style={{ height: 1, background: C.line, margin: '4px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16 }}><b>Estimated cost</b><b style={{ color: C.orange }}>~₹{preview.cost.toLocaleString('en-IN')}</b></div>
            {preview.waitsUntil && <div style={{ fontSize: 13, color: '#7C2D12' }}>It is outside 9 AM to 9 PM IST, so this will start {fmtWhen(preview.waitsUntil)}.</div>}
          </div>
        )}
        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Your mobile (for a test)
            <input value={testPhone} onChange={e => setTestPhone(e.target.value)} placeholder="98XXXXXXXX" inputMode="tel" style={{ ...input, marginTop: 6 }} />
          </label>
          <button onClick={doTest} disabled={!!busy || !usableChannels.length} style={btn(false, !!busy)}>{busy === 'test' ? 'Sending test…' : 'Send a Test to Me'}</button>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Send later (optional)
            <input type="datetime-local" value={scheduleAt} onChange={e => setScheduleAt(e.target.value)} style={{ ...input, marginTop: 6 }} />
          </label>
          <button onClick={() => { setConfirmText(''); setConfirmOpen(true) }} disabled={!preview || !preview.total || !!busy} style={btn(true, !preview || !preview.total || !!busy)}>Review and Send</button>
        </div>
        {msg && <div style={{ marginTop: 12, padding: 12, borderRadius: 10, fontSize: 14, background: msg.ok ? '#ECFDF5' : '#FEF2F2', color: msg.ok ? '#065F46' : '#B91C1C' }}>{msg.text}</div>}
        <div style={{ marginTop: 14, padding: 12, background: '#FFF7ED', borderRadius: 10, fontSize: 12.5, lineHeight: 1.5, color: '#7C2D12' }}>
          Sends go out only 9 AM to 9 PM IST, about 15 a second. Promotional WhatsApp: at most one per dentist per week, never to anyone who replied STOP. Emails carry an Unsubscribe link.
        </div>
      </div>

      {confirmOpen && preview && (
        <div role="dialog" aria-modal="true" aria-label="Confirm send" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 }}>
          <div style={{ ...card, maxWidth: 440, width: '100%', boxShadow: '0 20px 50px rgba(15,23,42,.25)' }}>
            <div style={stepLabel}>CONFIRM BEFORE SENDING</div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>Send “{tpl.label}” to {preview.total} {preview.total === 1 ? 'dentist' : 'dentists'}?</div>
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: '#334155' }}>
              <div>Channels: {usableChannels.map(c => CH_LABEL[c]).join(' + ')}</div>
              <div>When: {scheduleAt ? fmtWhen(new Date(scheduleAt).toISOString()) : preview.waitsUntil ? fmtWhen(preview.waitsUntil) : 'now'}</div>
              <div>Estimated cost: <b style={{ color: C.orange }}>~₹{preview.cost.toLocaleString('en-IN')}</b></div>
            </div>
            {needsConfirm && (
              <label style={{ display: 'block', marginTop: 14, fontSize: 13, fontWeight: 600 }}>Type {preview.total} to confirm
                <input autoFocus value={confirmText} onChange={e => setConfirmText(e.target.value)} inputMode="numeric" style={{ ...input, marginTop: 6 }} />
              </label>
            )}
            <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
              <button onClick={() => setConfirmOpen(false)} style={{ ...btn(), flex: 1 }}>Go Back</button>
              <button onClick={doSend} disabled={!!busy || (needsConfirm && Number(confirmText) !== preview.total)}
                style={{ ...btn(true, !!busy || (needsConfirm && Number(confirmText) !== preview.total)), flex: 1 }}>
                {busy === 'send' ? 'Sending…' : `Send to ${preview.total}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Log ─────────────────────────────────────────────────────────────────

function LogView({ data, reload }: { data: Data; reload: () => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [rows, setRows] = useState<{ id: number; channel: string; to_address: string; status: string; error: string | null; sent_at: string | null; dentists: { name: string | null; city: string | null } | null }[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const live = data.campaigns.some(c => c.status === 'queued' || c.status === 'sending')
    if (!live) return
    const t = setInterval(reload, 15000)
    return () => clearInterval(t)
  }, [data.campaigns, reload])

  async function openRows(id: string) {
    if (open === id) { setOpen(null); return }
    setOpen(id); setRows([])
    const res = await fetch(`/api/admin/messages/campaigns/${id}`, { cache: 'no-store' })
    const j = await res.json().catch(() => ({}))
    setRows(j.recipients ?? [])
  }
  async function act(id: string, action: string) {
    if (action === 'cancel' && !confirm('Stop this send? Messages already sent stay sent.')) return
    setBusy(true)
    await fetch(`/api/admin/messages/campaigns/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
    setBusy(false); reload()
  }
  const sum = (c: Campaign, ch: string, st: string[]) => st.reduce((n, s) => n + (c.counts[ch]?.[s] ?? 0), 0)
  const th: React.CSSProperties = { textAlign: 'left', padding: '10px 12px', fontSize: 12, color: '#64748B', fontWeight: 700, letterSpacing: '.04em' }
  const td: React.CSSProperties = { padding: '10px 12px', fontSize: 13, borderTop: `1px solid ${C.line}`, verticalAlign: 'top' }

  return (
    <div>
      <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 980 }}>
          <thead><tr>
            <th style={th}>WHEN (IST)</th><th style={th}>TEMPLATE</th><th style={th}>AUDIENCE</th><th style={th}>TO</th>
            <th style={th}>WHATSAPP</th><th style={th}>EMAIL</th><th style={th}>SMS</th><th style={th}>COST</th><th style={th}>STATUS</th>
          </tr></thead>
          <tbody>
            {data.campaigns.map(c => (
              <Fragment key={c.id}>
                <tr onClick={() => openRows(c.id)} style={{ cursor: 'pointer', background: open === c.id ? '#EFF6FF' : c.is_test ? C.soft : '#fff' }}>
                  <td style={td}>{fmtWhen(c.created_at)}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{c.template_label}{c.is_test && <span style={{ color: '#64748B', fontWeight: 500 }}> · test</span>}</td>
                  <td style={td}>{c.audience_label}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{c.recipient_count}</td>
                  <td style={td}>{c.channels.includes('whatsapp') ? `${sum(c, 'whatsapp', ['sent', 'delivered', 'read'])} sent · ${sum(c, 'whatsapp', ['delivered', 'read'])} delivered · ${sum(c, 'whatsapp', ['read'])} read · ${sum(c, 'whatsapp', ['failed'])} failed` : '—'}</td>
                  <td style={td}>{c.channels.includes('email') ? `${sum(c, 'email', ['sent'])} sent · ${sum(c, 'email', ['failed'])} failed` : '—'}</td>
                  <td style={td}>{c.channels.includes('sms') ? `${sum(c, 'sms', ['sent'])} sent · ${sum(c, 'sms', ['failed'])} failed` : '—'}</td>
                  <td style={td}>{c.cost_estimate != null ? `~₹${c.cost_estimate}` : '—'}</td>
                  <td style={td} onClick={e => e.stopPropagation()}>
                    <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{c.status === 'queued' && new Date(c.send_after) > new Date() ? `Starts ${fmtWhen(c.send_after)}` : c.status}</div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                      {(c.status === 'queued' || c.status === 'sending') && <button disabled={busy} onClick={() => act(c.id, 'pause')} style={{ ...btn(), padding: '5px 9px', fontSize: 12 }}>Pause</button>}
                      {c.status === 'paused' && <button disabled={busy} onClick={() => act(c.id, 'resume')} style={{ ...btn(), padding: '5px 9px', fontSize: 12 }}>Resume</button>}
                      {['queued', 'sending', 'paused'].includes(c.status) && <button disabled={busy} onClick={() => act(c.id, 'cancel')} style={{ ...btn(), padding: '5px 9px', fontSize: 12, color: '#B91C1C' }}>Stop</button>}
                    </div>
                  </td>
                </tr>
                {open === c.id && (
                  <tr><td colSpan={9} style={{ padding: 0, borderTop: `1px solid ${C.line}` }}>
                    <div style={{ maxHeight: 360, overflowY: 'auto', background: C.soft }}>
                      {!rows.length && <div style={{ padding: 12, fontSize: 13, color: C.grey }}>Loading…</div>}
                      {rows.map(r => (
                        <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '1.4fr 0.7fr 1.2fr 0.8fr 2fr', gap: 10, padding: '7px 14px', fontSize: 13, borderBottom: `1px solid ${C.line}` }}>
                          <span>{r.dentists?.name || r.to_address}</span><span>{CH_LABEL[r.channel as Channel]}</span><span style={{ color: '#64748B' }}>{r.to_address}</span>
                          <span style={{ fontWeight: 600, color: r.status === 'failed' ? '#B91C1C' : r.status === 'skipped' ? '#64748B' : '#065F46', textTransform: 'capitalize' }}>{r.status}</span>
                          <span style={{ color: '#64748B' }}>{r.error || (r.sent_at ? fmtWhen(r.sent_at) : '')}</span>
                        </div>
                      ))}
                    </div>
                  </td></tr>
                )}
              </Fragment>
            ))}
            {!data.campaigns.length && <tr><td colSpan={9} style={{ ...td, color: C.grey }}>No sends from the new Messages page yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 18, fontSize: 15, fontWeight: 700 }}>Older email sends (old Communications tab)</div>
      <div style={{ ...card, padding: 0, marginTop: 8, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
          <tbody>
            {data.legacy.map(l => (
              <tr key={l.id}><td style={td}>{fmtWhen(l.created_at)}</td><td style={{ ...td, fontWeight: 600 }}>{l.subject}</td><td style={td}>{l.mode}</td><td style={td}>{l.recipient_count} sent · {l.failed_count} failed</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 13, color: C.grey }}>WhatsApp delivered and read come from MSG91 (On Outbound Report webhook). Click a row to see each dentist.</p>
    </div>
  )
}

// ── Templates ───────────────────────────────────────────────────────────

function TemplatesView({ data, reload }: { data: Data; reload: () => void }) {
  const [edits, setEdits] = useState<Record<string, { wa: boolean; sms: string }>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const val = (t: Tpl) => edits[t.id] ?? { wa: t.settings.whatsapp_live, sms: t.settings.sms_template_id || '' }

  async function save(t: Tpl) {
    setSaving(t.id); setErr(null)
    const v = val(t)
    const res = await fetch('/api/admin/messages/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ templateId: t.id, whatsappLive: v.wa, smsTemplateId: v.sms }) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) setErr(j?.error || 'Could not save')
    setSaving(null); reload()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ ...card, fontSize: 14, lineHeight: 1.6, color: '#334155' }}>
        <b>How a template goes live.</b> Email works at once. WhatsApp: create the template in MSG91 (script <b>admin-messages/2-create-whatsapp-templates-mac.sh</b>), wait for Meta to approve it, then tick <b>Approved by Meta</b> here. SMS: register the SMS text on your DLT portal under sender DNTPRM, add it in MSG91 Flow, then paste its template id here. Account messages only; promotional SMS is blocked for DND numbers.
      </div>
      {err && <div style={{ ...card, color: '#B91C1C' }}>{err}</div>}
      {data.templates.map(t => {
        const v = val(t)
        const dirty = v.wa !== t.settings.whatsapp_live || v.sms !== (t.settings.sms_template_id || '')
        return (
          <div key={t.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{t.label} <span style={{ fontSize: 12, fontWeight: 600, color: t.kind === 'promo' ? '#9A3412' : '#065F46' }}>· {t.kind === 'promo' ? 'Announcement' : 'Account message'}</span></div>
              <div style={{ fontSize: 13, color: C.grey }}>{t.hint}</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 12 }}>
              <div style={{ background: C.soft, borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>WHATSAPP {t.whatsapp ? `· ${t.whatsapp.name} · ${t.whatsapp.category}` : ''}</div>
                <div style={{ fontSize: 13, marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{t.whatsapp ? t.whatsapp.body : 'No WhatsApp version.'}</div>
                {t.whatsapp && (
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, fontSize: 13, fontWeight: 600 }}>
                    <input type="checkbox" checked={v.wa} onChange={e => setEdits({ ...edits, [t.id]: { ...v, wa: e.target.checked } })} /> Approved by Meta
                  </label>
                )}
                <div style={{ fontSize: 12, marginTop: 6, color: t.status.whatsapp.ok ? '#065F46' : '#9A3412' }}>{t.status.whatsapp.ok ? 'Live' : t.status.whatsapp.why}</div>
              </div>
              <div style={{ background: C.soft, borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>EMAIL</div>
                <div style={{ fontSize: 13, marginTop: 6, fontWeight: 700 }}>{t.email.subject}</div>
                <div style={{ fontSize: 13, marginTop: 4, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{t.email.body}</div>
                <div style={{ fontSize: 12, marginTop: 6, color: t.status.email.ok ? '#065F46' : '#9A3412' }}>{t.status.email.ok ? 'Live' : t.status.email.why}</div>
              </div>
              <div style={{ background: C.soft, borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>SMS (DLT TEXT)</div>
                <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>{t.sms ? t.sms.text : t.kind === 'promo' ? 'Not used for announcements (DND blocks promotional SMS).' : 'No SMS version.'}</div>
                {t.sms && (
                  <label style={{ display: 'block', marginTop: 10, fontSize: 13, fontWeight: 600 }}>MSG91 Flow template id
                    <input value={v.sms} onChange={e => setEdits({ ...edits, [t.id]: { ...v, sms: e.target.value } })} placeholder="After DLT approval" style={{ ...input, marginTop: 6 }} />
                  </label>
                )}
                <div style={{ fontSize: 12, marginTop: 6, color: t.status.sms.ok ? '#065F46' : '#9A3412' }}>{t.status.sms.ok ? 'Live' : t.status.sms.why}</div>
              </div>
            </div>
            {dirty && <button onClick={() => save(t)} disabled={saving === t.id || !data.tablesReady} style={{ ...btn(true, saving === t.id || !data.tablesReady), marginTop: 12 }}>{saving === t.id ? 'Saving…' : 'Save'}</button>}
          </div>
        )
      })}
    </div>
  )
}
