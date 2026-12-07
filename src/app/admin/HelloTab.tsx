'use client'

// Admin › Personal Hello (6 Dec 2026, features dentists will love, round 2).
// Every new dentist gets one personal hello from a real person on the team,
// from that person's own WhatsApp (a wa.me link, so no template is needed).
// Voice notes and calls stay manual: tap Called after a call. The sender's
// name is kept on this device so the message is signed by whoever sends it.

import { useEffect, useState } from 'react'

const C = { text: '#0F172A', muted: '#475569', border: '#E2E8F0', soft: '#F8FAFC', blue: '#0B6FB8', green: '#15803D', red: '#B91C1C', amber: '#B45309' }
const btn = { padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', color: C.text, textDecoration: 'none', whiteSpace: 'nowrap' } as const

interface Item { id: string; name: string; slug: string | null; city: string | null; qualifications: string | null; phone: string | null; joinedAt: string; claimed: boolean; channel?: string; sentBy?: string | null; at?: string }

function waNumber(s: string | null): string | null {
  const d = String(s || '').replace(/\D/g, '')
  if (!d) return null
  return d.length === 10 ? '91' + d : d
}

function ago(iso: string): string {
  const h = Math.round((Date.now() - Date.parse(iso)) / 3600000)
  if (h < 24) return `${Math.max(h, 1)} h ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}

export default function HelloTab() {
  const [data, setData] = useState<{ enabled: boolean; queue: Item[]; done: number; recent: Item[] } | null>(null)
  const [sender, setSender] = useState('Ashish')
  const [err, setErr] = useState('')
  const load = () => fetch('/api/admin/hello').then(r => r.json()).then(d => { if (d.error) setErr(d.error); else setData(d) }).catch(() => setErr('Could not load'))
  useEffect(() => {
    let s: string | null = null
    try { s = localStorage.getItem('helloSender') } catch {}
    const t = setTimeout(() => { if (s) setSender(s); load() }, 0)
    return () => clearTimeout(t)
  }, [])
  const saveSender = (s: string) => { setSender(s); try { localStorage.setItem('helloSender', s) } catch {} }

  const mark = async (it: Item, channel: string, undo = false) => {
    setData(d => d && ({ ...d, queue: undo ? d.queue : d.queue.filter(x => x.id !== it.id), done: d.done + (undo ? 0 : channel === 'skipped' ? 0 : 1) }))
    await fetch('/api/admin/hello', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentistId: it.id, channel, sentBy: sender, undo }) })
    if (undo) load()
  }

  if (err) return <div style={{ color: C.red }}>{err}</div>
  if (!data) return <div style={{ color: C.muted }}>Loading…</div>
  if (!data.enabled) return <div style={{ color: C.amber, fontSize: 14 }}>Personal Hello opens once the round 2 SQL (love-2/1-run-in-supabase.sql) is run in Supabase.</div>

  const message = (it: Item) => {
    const first = it.name.replace(/^Dr\.?\s*/i, '').split(' ')[0]
    const hi = it.name.startsWith('Dr') ? `Dr. ${first}` : first
    return `Hello ${hi}, this is ${sender || 'the team'} from DentistIn. I saw you joined us${it.city && it.city !== 'Student' ? ` from ${it.city}` : ''}, and I wanted to say a personal welcome. If anything on DentistIn is confusing, or there's something you wish it did, just reply here. I read every message.${it.slug ? `\n\nYour profile: https://dentistinindia.in/professional/${it.slug}` : ''}`
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: C.text }}>Personal Hello</h2>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          New dentists from the last 60 days that nobody has welcomed personally yet, newest first. Send Hello opens WhatsApp on your phone with a message signed by you; edit it before sending. A voice note or a call means even more: after a call, tap Mark Called.
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {[['Waiting for a Hello', data.queue.length], ['Welcomed So Far', data.done], ['Of the First 200', `${Math.min(data.done, 200)} of 200`]].map(([l, v]) => (
          <div key={String(l)} style={{ background: C.soft, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>{v}</div>
          </div>
        ))}
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: C.muted }}>
        Signed by
        <input value={sender} onChange={e => saveSender(e.target.value)} maxLength={40} style={{ padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 10, fontSize: 14 }} />
      </label>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', fontWeight: 800, fontSize: 14 }}>Waiting for a Hello</div>
        {data.queue.length === 0 && <div style={{ padding: '12px 14px', borderTop: `1px solid ${C.border}`, fontSize: 13, color: C.muted }}>Everyone new has had a personal hello.</div>}
        {data.queue.map(it => {
          const wa = waNumber(it.phone)
          return (
            <div key={it.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '12px 14px', borderTop: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  {it.slug ? <a href={`https://dentistinindia.in/professional/${it.slug}`} target="_blank" rel="noreferrer" style={{ color: C.text, textDecoration: 'none' }}>{it.name}</a> : it.name}
                </div>
                <div style={{ fontSize: 12.5, color: C.muted }}>{[it.qualifications, it.city, `${it.claimed ? 'joined DentistIn' : 'registered'} ${ago(it.joinedAt)}`].filter(Boolean).join(' · ')}</div>
              </div>
              {wa
                ? <a style={{ ...btn, background: C.green, color: '#fff', borderColor: C.green }} href={`https://wa.me/${wa}?text=${encodeURIComponent(message(it))}`} target="_blank" rel="noreferrer" onClick={() => setTimeout(() => mark(it, 'whatsapp'), 400)}>Send Hello</a>
                : <span style={{ fontSize: 12.5, color: C.muted }}>No phone</span>}
              {wa && <a style={btn} href={`tel:+${wa}`}>Call</a>}
              {wa && <button style={btn} onClick={() => mark(it, 'call')}>Mark Called</button>}
              <button style={{ ...btn, color: C.muted }} onClick={() => mark(it, 'skipped')}>Skip</button>
            </div>
          )
        })}
      </div>
      {data.recent.length > 0 && (
        <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', fontWeight: 800, fontSize: 14 }}>Recently Welcomed</div>
          {data.recent.map(it => (
            <div key={it.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 14px', borderTop: `1px solid ${C.border}`, fontSize: 13 }}>
              <div style={{ flex: 1 }}><b>{it.name}</b> <span style={{ color: C.muted }}>· {it.channel === 'skipped' ? 'skipped' : `${it.channel === 'call' ? 'called' : 'WhatsApp hello'} by ${it.sentBy || 'team'}`} · {it.at ? ago(it.at) : ''}</span></div>
              <button style={{ ...btn, padding: '5px 10px', fontSize: 12, color: C.muted }} onClick={() => mark(it, '', true)}>Undo</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
