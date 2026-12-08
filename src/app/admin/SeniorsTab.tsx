'use client'

// Admin › Seniors (6 Dec 2026, features dentists will love, round 2).
// Respected senior dentists the team personally invited to share about one
// case a month. Marking them here shows their cases in "From Our Seniors"
// on home and on /seniors, and adds a DentistIn Senior badge to their
// profile. The nudge is a personal WhatsApp from the team's own phone.

import { useEffect, useState } from 'react'
import type { Senior } from '@/lib/seniors'

const C = { text: '#0F172A', muted: '#475569', border: '#E2E8F0', soft: '#F8FAFC', blue: '#1877F2', green: '#15803D', red: '#B91C1C', amber: '#B45309' }
const input = { padding: '9px 11px', border: `1px solid ${C.border}`, borderRadius: 10, fontSize: 14, minWidth: 0 } as const
const btn = { padding: '9px 14px', borderRadius: 10, border: `1px solid ${C.border}`, background: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', color: C.text, textDecoration: 'none' } as const

function waNumber(s: string | null): string | null {
  const d = String(s || '').replace(/\D/g, '')
  if (!d) return null
  return d.length === 10 ? '91' + d : d
}

export default function SeniorsTab() {
  const [data, setData] = useState<{ enabled: boolean; seniors: Senior[] } | null>(null)
  const [ref, setRef] = useState('')
  const [line, setLine] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => fetch('/api/admin/seniors').then(r => r.json()).then(setData).catch(() => setMsg('Could not load'))
  useEffect(() => { load() }, [])

  const add = async () => {
    setBusy(true); setMsg('')
    const r = await fetch('/api/admin/seniors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref, line }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setMsg(d.error || 'Could not save'); return }
    setMsg(`${d.name} is now a DentistIn Senior.`); setRef(''); setLine(''); load()
  }
  const remove = async (id: string) => {
    await fetch(`/api/admin/seniors?id=${id}`, { method: 'DELETE' }); load()
  }

  if (!data) return <div style={{ color: C.muted }}>{msg || 'Loading…'}</div>
  if (!data.enabled) return <div style={{ color: C.amber, fontSize: 14 }}>Seniors open once the round 2 SQL (love-2/1-run-in-supabase.sql) is run in Supabase.</div>

  const shared = data.seniors.filter(s => s.casesThisMonth > 0).length
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: C.text }}>Seniors</h2>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          Respected seniors you invited personally to share about one case a month. Their new cases show in &quot;From Our Seniors&quot; on every dentist&apos;s home and on /seniors, and their profile gets a DentistIn Senior badge. Inviting them is a call or a visit; this is the list.
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {[['Seniors', data.seniors.length], ['Shared This Month', `${shared} of ${data.seniors.length}`]].map(([l, v]) => (
          <div key={String(l)} style={{ background: C.soft, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>Add a Senior</div>
        <input style={input} value={ref} onChange={e => setRef(e.target.value)} placeholder="Profile link or slug, e.g. dentistinindia.in/professional/dr-..." />
        <input style={input} value={line} onChange={e => setLine(e.target.value)} maxLength={80} placeholder="Short line (optional), e.g. Prosthodontist, 30 years · Pune" />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button style={{ ...btn, background: C.blue, color: '#fff', borderColor: C.blue }} disabled={busy || !ref.trim()} onClick={add}>{busy ? 'Saving…' : 'Add Senior'}</button>
          {msg && <span style={{ fontSize: 13, color: C.muted }}>{msg}</span>}
        </div>
      </div>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        {data.seniors.length === 0 && <div style={{ padding: 14, fontSize: 13, color: C.muted }}>No seniors yet.</div>}
        {data.seniors.map(s => {
          const first = s.name.replace(/^Dr\.?\s*/i, '').split(' ')[0]
          const wa = waNumber(s.phone)
          const text = `Hello Dr. ${first}, warm greetings from DentistIn. Young dentists across India learn so much from your cases. Would you share one case this month? Even a short one helps. Post here: https://dentistinindia.in/cases/new`
          return (
            <div key={s.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderTop: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <a href={`https://dentistinindia.in/professional/${s.slug}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, fontSize: 14, color: C.text, textDecoration: 'none' }}>{s.name}</a>
                <div style={{ fontSize: 12.5, color: C.muted }}>{s.line}</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: s.casesThisMonth ? C.green : C.amber }}>
                  {s.casesThisMonth ? `${s.casesThisMonth} case${s.casesThisMonth === 1 ? '' : 's'} this month` : s.lastCaseAt ? `No case this month · last ${new Date(s.lastCaseAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'No case yet'}
                </div>
              </div>
              {wa && !s.casesThisMonth && <a style={{ ...btn, color: C.green }} href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Nudge on WhatsApp</a>}
              <button style={{ ...btn, color: C.red }} onClick={() => remove(s.id)}>Remove</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
