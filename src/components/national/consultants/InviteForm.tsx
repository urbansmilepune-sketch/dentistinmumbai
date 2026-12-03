'use client'

// Invite a dentist who isn't on DentistIn from the consultant pages:
// role 'consultant' (a GP invites the consultant they already call) or
// 'clinic' (a consultant invites a clinic they visit). DentistIn sends one
// WhatsApp message (consultant_invite template) with the inviter's link.

import { useState } from 'react'
import Link from 'next/link'
import { CONSULTANT_SPECIALTIES } from '@/lib/consultantSpecialties'

const input: React.CSSProperties = { width: '100%', minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 16, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }
const label: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }

export default function InviteForm({ role, defaultSpecialty }: { role: 'consultant' | 'clinic'; defaultSpecialty?: string }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [spec, setSpec] = useState(defaultSpecialty || 'endodontics')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<{ text: string; href?: string } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setErr(null)
    try {
      const res = await fetch('/api/consultants/invite', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, role, specialty: role === 'consultant' ? spec : null }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not send. Please try again.'); return }
      if (j.already) {
        setDone(j.slug
          ? { text: `${j.name} is already on DentistIn as a consultant.`, href: `/consultants/${j.slug}` }
          : { text: `${j.name} is already on DentistIn.${role === 'consultant' ? ' Ask them to list their visit days at dentistinindia.in/consultants/setup.' : ''}` })
      } else {
        setDone({ text: j.sent
          ? `Invite sent on WhatsApp. ${role === 'consultant' ? 'When they list their days, they are added to your consultants.' : 'When they join, they can book your visits here.'}`
          : 'Invite saved. We could not send the WhatsApp message just now; we will try again.' })
      }
      setName(''); setPhone('')
    } catch {
      setErr('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <label htmlFor={`inv-name-${role}`} style={label}>Name</label>
        <input id={`inv-name-${role}`} value={name} onChange={e => setName(e.target.value)} required maxLength={60} placeholder={role === 'consultant' ? 'Dr. Sameer Joshi' : 'Dr. Neha Patil'} style={input} />
      </div>
      <div>
        <label htmlFor={`inv-phone-${role}`} style={label}>WhatsApp Number</label>
        <input id={`inv-phone-${role}`} value={phone} onChange={e => setPhone(e.target.value)} required inputMode="numeric" maxLength={14} placeholder="98220 55501" style={input} />
      </div>
      {role === 'consultant' && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CONSULTANT_SPECIALTIES.map(s => (
            <button key={s.slug} type="button" onClick={() => setSpec(s.slug)} aria-pressed={spec === s.slug}
              style={{ minHeight: 36, padding: '0 12px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)', border: spec === s.slug ? '1px solid #1D4ED8' : '1px solid #CBD5E1', background: spec === s.slug ? '#1D4ED8' : '#fff', color: spec === s.slug ? '#fff' : '#0F1923' }}>
              {s.short}
            </button>
          ))}
        </div>
      )}
      <button type="submit" disabled={busy} style={{ minHeight: 46, borderRadius: 10, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Sending…' : 'Send Invite'}
      </button>
      {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B' }}>{err}</p>}
      {done && (
        <p style={{ margin: 0, fontSize: 13.5, background: '#E8F7EE', color: '#166534', borderRadius: 10, padding: 10 }}>
          {done.text} {done.href && <Link href={done.href} style={{ color: '#166534', fontWeight: 700 }}>See Profile</Link>}
        </p>
      )}
    </form>
  )
}
