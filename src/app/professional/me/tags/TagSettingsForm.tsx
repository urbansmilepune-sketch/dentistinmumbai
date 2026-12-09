'use client'

// Who Can Tag Me, Tag Alerts, Review Tags First, tags waiting for your OK,
// and people you stopped from tagging you. Each change saves straight away.
import { useEffect, useState } from 'react'
import Link from 'next/link'

type Who = 'all' | 'follow' | 'none'
interface Settings { who: Who; alerts: boolean; review: boolean }
interface Tagged { tagId: string; kind: 'case' | 'post'; title: string; href: string; by: { name: string }; hidden: boolean }
interface Stopped { id: string; name: string }

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, overflow: 'hidden' }
const small: React.CSSProperties = { minHeight: 34, padding: '0 12px', borderRadius: 17, border: '1px solid #CBD5E1', background: '#fff', color: '#0F172A', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }
const heading: React.CSSProperties = { fontSize: 12.5, fontWeight: 700, color: '#334155', margin: '0 2px 6px' }

export default function TagSettingsForm({ profileHref }: { profileHref: string }) {
  const [s, setS] = useState<Settings | null>(null)
  const [ready, setReady] = useState(true)
  const [waiting, setWaiting] = useState<Tagged[]>([])
  const [stopped, setStopped] = useState<Stopped[]>([])
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/tags/settings').then(r => r.json()).then(d => {
      setS(d.settings || { who: 'all', alerts: true, review: false })
      setReady(d.ready !== false)
      setWaiting(d.waiting || [])
      setStopped(d.stopped || [])
    }).catch(() => setMsg('Could not load. Please refresh.'))
  }, [])

  async function save(body: Record<string, unknown>, next: Settings) {
    const before = s
    setS(next); setMsg(null)
    const res = await fetch('/api/tags/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    if (!res?.ok) { setS(before); setMsg('Could not save. Please try again.') } else setMsg('Saved')
  }

  async function tagAction(t: Tagged, action: 'approve' | 'remove') {
    const res = await fetch(`/api/tags/${t.tagId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => null)
    if (res?.ok) setWaiting(w => w.filter(x => x.tagId !== t.tagId))
    else setMsg('Could not save. Please try again.')
  }

  async function allow(p: Stopped) {
    const res = await fetch('/api/tags/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ allow: p.id }) }).catch(() => null)
    if (res?.ok) setStopped(list => list.filter(x => x.id !== p.id))
    else setMsg('Could not save. Please try again.')
  }

  if (!s) return <p style={{ fontSize: 14, color: '#475569' }}>{msg || 'Loading…'}</p>

  const sw = (on: boolean) => (
    <span aria-hidden="true" style={{ width: 42, height: 24, borderRadius: 99, background: on ? '#1877F2' : '#CBD5E1', position: 'relative', flex: 'none' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: '50%', background: '#fff' }} />
    </span>
  )
  const row = (label: string, hint: string, on: boolean, key: 'push_tags' | 'tag_review', top: boolean) => (
    <button type="button" role="switch" aria-checked={on}
      onClick={() => save({ key, on: !on }, key === 'push_tags' ? { ...s, alerts: !on } : { ...s, review: !on })}
      style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '13px 14px', minHeight: 56, border: 'none', borderTop: top ? '1px solid #E2E8F0' : 'none', background: '#fff', textAlign: 'left', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 700, fontSize: 14, color: '#0F172A' }}>{label}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{hint}</span>
      </span>
      {sw(on)}
    </button>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {!ready && <p style={{ margin: 0, fontSize: 13, color: '#9A3412', background: '#FDF0E6', borderRadius: 10, padding: '10px 12px' }}>Tagging opens very soon. You can set your choices now.</p>}
      <div>
        <div style={heading}>Who Can Tag Me</div>
        <div style={{ ...card, padding: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }} role="radiogroup" aria-label="Who Can Tag Me">
          {([['all', 'Any Dentist'], ['follow', 'People I Follow'], ['none', 'Nobody']] as [Who, string][]).map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={s.who === v} onClick={() => save({ who: v }, { ...s, who: v })}
              style={{ ...small, minHeight: 38, padding: '0 16px', borderRadius: 19, background: s.who === v ? '#1877F2' : '#fff', borderColor: s.who === v ? '#1877F2' : '#CBD5E1', color: s.who === v ? '#fff' : '#0F172A' }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div style={card}>
        {row('Tag Alerts', 'Phone alert when someone tags or mentions me', s.alerts, 'push_tags', false)}
        {row('Review Tags First', 'Tagged cases show on my profile only after I approve', s.review, 'tag_review', true)}
      </div>

      {waiting.length > 0 && (
        <div>
          <div style={heading}>Waiting For Your OK</div>
          <div style={card}>
            {waiting.map((t, i) => (
              <div key={t.tagId} style={{ padding: 14, borderTop: i ? '1px solid #E2E8F0' : 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Link href={t.href} style={{ fontSize: 14.5, fontWeight: 600, color: '#0F172A', textDecoration: 'none' }}>{t.title}</Link>
                <span style={{ fontSize: 12.5, color: '#64748B' }}>{t.by.name} tagged you in a {t.kind}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={() => tagAction(t, 'approve')} style={{ ...small, background: '#1877F2', borderColor: '#1877F2', color: '#fff' }}>Approve</button>
                  <button type="button" onClick={() => tagAction(t, 'remove')} style={small}>Remove Me</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div style={heading}>Stopped From Tagging Me</div>
        <div style={{ ...card, padding: stopped.length ? 0 : 14 }}>
          {stopped.length === 0
            ? <span style={{ fontSize: 13, color: '#64748B' }}>Nobody. On a case you are tagged in, tap Stop to block one person from tagging you.</span>
            : stopped.map((p, i) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 14px', borderTop: i ? '1px solid #E2E8F0' : 'none' }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{p.name}</span>
                <button type="button" onClick={() => allow(p)} style={small}>Allow Again</button>
              </div>
            ))}
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B', lineHeight: 1.5 }}>
        The person who tagged you is never told when you remove yourself or stop them. Blocked dentists can&apos;t tag you. Each dentist can tag up to 10 colleagues per case or post and 30 a day.
        {msg && <strong style={{ marginLeft: 6, color: msg === 'Saved' ? '#1877F2' : '#B91C1C' }}>{msg}</strong>}
      </p>
      <div><Link href={profileHref} style={{ ...small, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', minHeight: 40 }}>See My Tagged Cases</Link></div>
    </div>
  )
}
