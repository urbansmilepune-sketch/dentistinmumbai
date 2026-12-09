'use client'

// Small shared pieces for the CEO admin screens (9 Dec 2026). Brand colours
// only: #1877F2 blue, #EF8232 orange, #0F172A navy, plus neutral greys.

import type { CSSProperties, ReactNode } from 'react'
import { DENTIST_TYPE_LABEL, type DentistType } from '@/lib/dentistType'

export const C = {
  blue: '#1877F2', orange: '#EF8232', navy: '#0F172A', text: '#0F172A', muted: '#475569', faint: '#64748B',
  border: '#E2E8F0', soft: '#F8FAFC', track: '#F1F5F9', bg: '#F5F7FA', orangeSoft: '#FFF4EB', orangeText: '#8A3F10', blueSoft: '#E7F0FE', blueText: '#0B4FB3',
}

export const num = (v: number) => Math.round(v).toLocaleString('en-IN')
export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : '0%')
export const ago = (isoTime: string | null) => {
  if (!isoTime) return '—'
  const s = Math.max(0, (Date.now() - Date.parse(isoTime)) / 1000)
  if (s < 90) return 'Now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(isoTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}

export const card: CSSProperties = { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 16, padding: 18, minWidth: 0 }
export const h2: CSSProperties = { margin: 0, fontSize: 17, fontWeight: 800, color: C.text }
export const sub: CSSProperties = { margin: '4px 0 12px', fontSize: 13, color: C.faint, lineHeight: 1.45 }

export function Card({ title, note, children, style }: { title?: string; note?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section style={{ ...card, ...style }}>
      {title && <h2 style={h2}>{title}</h2>}
      {note && <p style={sub}>{note}</p>}
      {!note && title && <div style={{ height: 10 }} />}
      {children}
    </section>
  )
}

export function Kpi({ label, value, delta, deltaTone = 'flat', note }: { label: string; value: string; delta?: string; deltaTone?: 'up' | 'down' | 'flat'; note?: string }) {
  const col = deltaTone === 'up' ? C.blue : deltaTone === 'down' ? '#B4561A' : C.faint
  return (
    <div style={{ ...card, padding: '14px 16px' }}>
      <div style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 28, fontWeight: 800, color: C.text }}>{value}</span>
        {delta && <span style={{ fontSize: 13, fontWeight: 700, color: col }}>{delta}</span>}
      </div>
      {note && <div style={{ fontSize: 12, color: C.faint, marginTop: 4 }}>{note}</div>}
    </div>
  )
}

export function Bars({ rows, color = C.blue, highlight, labelWidth = 200, showPct }: { rows: { label: string; n: number; note?: string }[]; color?: string; highlight?: string; labelWidth?: number; showPct?: number }) {
  const max = Math.max(1, ...rows.map(r => r.n))
  if (!rows.length) return <p style={{ ...sub, margin: 0 }}>Nothing yet.</p>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map(r => (
        <div key={r.label} style={{ display: 'grid', gridTemplateColumns: `minmax(0, ${labelWidth}px) 1fr 96px`, gap: 12, alignItems: 'center', fontSize: 14 }}>
          <span style={{ color: C.text, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
          <span style={{ height: 12, background: C.track, borderRadius: 99, overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${(r.n / max) * 100}%`, minWidth: r.n > 0 ? 3 : 0, background: r.label === highlight ? C.orange : color, borderRadius: 99 }} />
          </span>
          <span style={{ textAlign: 'right' }}>
            <b>{r.note ?? num(r.n)}</b>
            {showPct ? <span style={{ fontSize: 12, color: C.faint, marginLeft: 6 }}>{pct(r.n, showPct)}</span> : null}
          </span>
        </div>
      ))}
    </div>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange, label, dark }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; dark?: boolean }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, padding: 3, gap: 2 }}>
      {options.map(o => {
        const on = o.id === value
        return (
          <button key={String(o.id)} onClick={() => onChange(o.id)} aria-pressed={on}
            style={{ border: 0, cursor: 'pointer', padding: '8px 12px', minHeight: 36, borderRadius: 8, fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', background: on ? (dark ? C.navy : C.blue) : 'transparent', color: on ? '#fff' : C.text }}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export const TYPE_OPTIONS: { id: 'all' | DentistType; label: string }[] = [
  { id: 'all', label: 'All Types' },
  { id: 'practising', label: DENTIST_TYPE_LABEL.practising },
  { id: 'no_clinic', label: DENTIST_TYPE_LABEL.no_clinic },
  { id: 'student', label: DENTIST_TYPE_LABEL.student },
]

export const TYPE_DOT: Record<DentistType, string> = { practising: C.blue, no_clinic: C.orange, student: C.navy }

export function Loading({ what }: { what: string }) {
  return <div style={{ ...card, color: C.faint, fontSize: 14 }}>Loading {what}…</div>
}

export function ErrorBox({ msg, retry }: { msg: string; retry: () => void }) {
  return (
    <div style={{ ...card, borderColor: '#F6CDAE', background: C.orangeSoft, fontSize: 14 }}>
      {msg} <button onClick={retry} style={{ marginLeft: 8, border: 0, background: 'none', color: C.blue, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Try Again</button>
    </div>
  )
}

export const grid = (min: number): CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 14 })
