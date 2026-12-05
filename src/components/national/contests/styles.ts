// Client-safe copies of the national `ui` styles the contest buttons need
// (@/lib/national is server-only).
import type { CSSProperties } from 'react'

const base: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 46, padding: '0 18px', borderRadius: 10, fontWeight: 700, fontSize: 15, textDecoration: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }
export const ui = {
  btn: { ...base, background: '#1D4ED8', color: '#fff', border: 'none' } as CSSProperties,
  btnGhost: { ...base, background: '#fff', color: '#0F1923', border: '1px solid #CBD5E1' } as CSSProperties,
  card: { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16 } as CSSProperties,
  sub: { fontSize: 15, color: '#475569', lineHeight: 1.6, margin: 0 } as CSSProperties,
}
