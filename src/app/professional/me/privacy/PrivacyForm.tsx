'use client'
import { useState } from 'react'
import type { MessageRule, NetworkPrivacy, PrivacySwitch } from '@/lib/networkPrivacy'

const GROUPS: Array<{ title: string; clinicOnly?: boolean; rows: Array<[PrivacySwitch, string, string?]> }> = [
  { title: 'Profile', rows: [
    ['photo', 'Profile Photo', 'Shown on your profile page'],
    ['clinic', 'Clinic Name and Area'],
    ['experience', 'Experience and Qualifications'],
  ] },
  { title: 'Contact and Clinic', clinicOnly: true, rows: [
    ['phone', 'Phone and WhatsApp', 'Off by default. Colleagues can still message you on DentistIn'],
    ['fees', 'Consultation Fees', 'Off by default'],
    ['timings', 'Clinic Timings'],
  ] },
  { title: 'Activity', rows: [
    ['cases', 'My Cases', 'The list on your profile. Cases still show in the feed'],
    ['posts', 'My Posts and Replies', 'The list on your profile. Posts still show in the feed'],
    ['counts', 'Follower Counts', 'Cases, followers, following and helpful numbers'],
  ] },
]
const RULES: Array<[MessageRule, string]> = [['all', 'Every Dentist'], ['follow', 'People I Follow'], ['none', 'No One']]

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: '12px 16px' }
const h: React.CSSProperties = { fontSize: 12, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.4, margin: '2px 0 6px' }

export default function PrivacyForm({ initial, student }: { initial: NetworkPrivacy; student: boolean }) {
  const [p, setP] = useState(initial)
  const [error, setError] = useState('')

  async function save(change: { key: PrivacySwitch; on: boolean } | { message: MessageRule }, next: NetworkPrivacy) {
    const before = p
    setP(next); setError('')
    try {
      const r = await fetch('/api/me/privacy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) })
      if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error || 'Could not save right now.')
    } catch (e) { setP(before); setError((e as Error).message) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <section style={card}>
        <div style={h}>Always Shown</div>
        <Row label="Name and Registration Checked" hint="Colleagues need these to trust a reply on a case">
          <span style={{ fontSize: 13, fontWeight: 700, color: '#64748B' }}>Always</span>
        </Row>
      </section>
      {GROUPS.filter(g => !(g.clinicOnly && student)).map(g => (
        <section key={g.title} style={card}>
          <div style={h}>{g.title}</div>
          {g.rows.map(([k, label, hint]) => (
            <Row key={k} label={label} hint={hint}>
              <button type="button" role="switch" aria-checked={p[k]} aria-label={label}
                onClick={() => save({ key: k, on: !p[k] }, { ...p, [k]: !p[k] })}
                style={{ width: 46, height: 28, borderRadius: 999, border: 'none', cursor: 'pointer', position: 'relative', background: p[k] ? '#0B6FB8' : '#CBD5E1', flexShrink: 0 }}>
                <span style={{ position: 'absolute', top: 3, left: p[k] ? 21 : 3, width: 22, height: 22, borderRadius: '50%', background: '#fff', transition: 'left .15s' }} />
              </button>
            </Row>
          ))}
        </section>
      ))}
      <section style={card}>
        <div style={h}>Who Can Message Me</div>
        <div role="radiogroup" style={{ display: 'flex', gap: 4, background: '#F1F5F9', borderRadius: 10, padding: 4 }}>
          {RULES.map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={p.message === v}
              onClick={() => p.message !== v && save({ message: v }, { ...p, message: v })}
              style={{ flex: 1, padding: '9px 4px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13, background: p.message === v ? '#fff' : 'transparent', color: p.message === v ? '#0B6FB8' : '#64748B' }}>
              {l}
            </button>
          ))}
        </div>
        <p style={{ fontSize: 12.5, color: '#64748B', margin: '8px 0 2px' }}>For new chats. Chats you already have keep working, and you can block anyone.</p>
      </section>
      {error && <p role="alert" style={{ color: '#B91C1C', fontSize: 14, margin: 0 }}>{error}</p>}
    </div>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#0F1923' }}>{label}</div>
        {hint && <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 1 }}>{hint}</div>}
      </div>
      {children}
    </div>
  )
}
