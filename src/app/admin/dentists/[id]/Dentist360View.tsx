'use client'

import type { Dentist360 } from '@/lib/adminCeo'
import { NATIONAL_HOST, cityOrigin, getCityBySlug } from '@/config/cities'
import { DENTIST_TYPE_LABEL, DENTIST_TYPE_STYLE } from '@/lib/dentistType'
import { C, Card, ago, card, grid, num } from '../../ceoUi'
import OpenClinicPanel from './OpenClinicPanel'

function waNumber(input: string | null | undefined): string | null {
  const digits = (input || '').replace(/\D/g, '')
  if (!digits) return null
  return digits.length === 10 ? '91' + digits : digits
}

const SHADES = ['#F1F5F9', '#BFD6FB', '#6FA6F6', '#1877F2']
const fmt = (v: string) => new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const fmtShort = (v: string) => new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

export default function Dentist360View({ data, canOpenPanel = false }: { data: Dentist360; canOpenPanel?: boolean }) {
  const d = data.dentist
  const st = DENTIST_TYPE_STYLE[d.type]
  const profileUrl = d.type === 'practising' ? `${cityOrigin(getCityBySlug(d.city || 'mumbai'))}/dentist/${d.slug}` : `https://${NATIONAL_HOST}/professional/${d.slug}`
  const wa = waNumber(d.whatsapp || d.phone)
  const missing = data.fields.filter(f => !f.done).map(f => f.label)
  const nudge = encodeURIComponent(`Hi ${d.name}, this is the dentistIN team.${missing.length ? ` Your profile is ${data.score}% done; adding ${missing.slice(0, 2).join(' and ').toLowerCase()} helps patients and colleagues find you.` : ''} Need any help?`)
  const weeks: { day: string; level: number }[][] = []
  for (let i = 0; i < data.heat.length; i += 7) weeks.push(data.heat.slice(i, i + 7))
  const s = data.stats

  return (
    <div style={{ background: C.bg, minHeight: '100vh', fontFamily: 'var(--font-body)', color: C.text }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 20px 48px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <a href="/admin" style={{ fontSize: 13, fontWeight: 600, color: C.blue }}>‹ Back To Admin</a>

        <header style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
          <div style={{ flex: '1 1 320px' }}>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>{d.name}</h1>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 13, alignItems: 'center' }}>
              <span style={{ padding: '3px 9px', borderRadius: 99, fontWeight: 700, background: st.bg, color: st.color, border: `1px solid ${st.border}` }}>{DENTIST_TYPE_LABEL[d.type]}</span>
              <span style={{ padding: '3px 9px', borderRadius: 99, fontWeight: 700, background: C.track }}>{d.verified ? 'Verified' : 'Not Verified'}</span>
              {d.openToWork && <span style={{ padding: '3px 9px', borderRadius: 99, fontWeight: 700, background: '#FDEFE4', color: C.orangeText }}>Open To Work</span>}
              <span style={{ color: C.muted }}>{[d.qualifications, d.specialties.slice(0, 2).join(', '), d.place].filter(Boolean).join(' · ')} · Joined {fmt(d.joined)} via {d.source}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {wa && <a href={`https://wa.me/${wa}?text=${nudge}`} target="_blank" rel="noopener noreferrer" style={btn(true)}>WhatsApp Nudge</a>}
            {canOpenPanel && d.type === 'practising' && <OpenClinicPanel dentistId={d.id} name={d.name} style={btn(false)} />}
            <a href={profileUrl} target="_blank" rel="noopener noreferrer" style={btn(false)}>See Profile</a>
            <a href={`/admin/dentists/${d.id}/edit`} style={btn(false)}>Edit</a>
          </div>
        </header>

        <section style={grid(170)}>
          <Stat label="Last Seen" value={s.lastSeen ? ago(s.lastSeen) : 'Never'} note={s.lastSeenWhere || '—'} />
          <Stat label="Days Active · 30" value={num(s.daysActive30)} note={`Website ${s.webDays30} · App ${s.appDays30}`} />
          <Stat label="Minutes · 7 Days" value={s.minutes7 == null ? '—' : num(s.minutes7)} note="Week-12 needs 70" />
          <Stat label="Profile Views · 30 Days" value={num(s.profileViews30)} note={`${num(s.taps30)} WhatsApp / call / book taps`} />
          <Stat label="Bookings · 30 Days" value={num(s.bookings30)} note="From patients" />
          <Stat label="Invited Dentists" value={num(s.invited)} note={`${num(s.invitedJoined)} joined the network`} />
        </section>

        <div style={grid(340)}>
          <Card title="What They Entered" note={`Profile ${data.score}% · scored for ${DENTIST_TYPE_LABEL[d.type]}`}>
            {data.fields.map(f => (
              <div key={f.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderTop: `1px solid ${C.track}`, fontSize: 13 }}>
                <span style={{ color: C.muted }}>{f.label}</span>
                <span style={{ fontWeight: 600, textAlign: 'right', color: f.done ? C.text : '#B4561A' }}>{f.value}</span>
              </div>
            ))}
          </Card>

          <Card title="Features They Use" note="Last 30 days · website + app">
            {data.uses.length === 0 && <p style={{ margin: 0, fontSize: 13, color: C.faint }}>Nothing in the last 30 days.</p>}
            {data.uses.map(u => {
              const max = data.uses[0]?.n || 1
              return (
                <div key={u.name} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 40px', gap: 10, alignItems: 'center', padding: '6px 0', fontSize: 13 }}>
                  <span>{u.name}</span>
                  <span style={{ height: 8, background: C.track, borderRadius: 99, overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${(u.n / max) * 100}%`, background: C.blue }} /></span>
                  <b style={{ textAlign: 'right' }}>{num(u.n)}</b>
                </div>
              )
            })}
            {data.neverTried.length > 0 && (
              <div style={{ marginTop: 10, padding: '10px 12px', background: C.orangeSoft, borderRadius: 10, fontSize: 13 }}>Never tried: {data.neverTried.join(', ')}.</div>
            )}
          </Card>

          <Card title="Activity Timeline" note="Newest first">
            <div style={{ maxHeight: 420, overflowY: 'auto' }}>
              {data.timeline.map((t, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '108px 1fr', gap: 10, padding: '8px 0', borderTop: `1px solid ${C.track}`, fontSize: 13 }}>
                  <span style={{ color: C.faint }}>{fmtShort(t.at)}</span>
                  <span><b style={{ fontWeight: 600 }}>{t.what}</b> <span style={{ color: C.faint }}>· {t.where}</span></span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card title="Days Active, Last 12 Weeks" note="Darker = more time or more done that day. Week-12 rule: 4+ days and 70+ minutes in a week.">
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))`, gap: 6, maxWidth: 720 }}>
            {weeks.map((w, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateRows: 'repeat(7, 14px)', gap: 3 }}>
                {w.map(x => <div key={x.day} title={x.day} style={{ background: SHADES[x.level], borderRadius: 3 }} />)}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function btn(primary: boolean) {
  return { minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 16px', borderRadius: 10, fontWeight: 600, fontSize: 14, textDecoration: 'none', background: primary ? C.blue : '#fff', color: primary ? '#fff' : C.text, border: primary ? 0 : `1px solid ${C.border}` } as const
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div style={{ ...card, padding: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{value}</div>
      <div style={{ fontSize: 12, color: C.faint }}>{note}</div>
    </div>
  )
}
