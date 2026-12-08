// Shared inline styles for the community pages (inline styles only, per repo rules).
import type { CSSProperties } from 'react'

export const BLUE = '#1877F2'
export const c = {
  card: { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16 } as CSSProperties,
  btn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 18px', borderRadius: 10, background: BLUE, color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' } as CSSProperties,
  btnGhost: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 16px', borderRadius: 10, background: '#fff', color: BLUE, fontWeight: 700, fontSize: 14, textDecoration: 'none', border: `1.5px solid ${BLUE}`, cursor: 'pointer', fontFamily: 'var(--font-body)' } as CSSProperties,
  btnPlain: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 36, padding: '0 12px', borderRadius: 8, background: '#fff', color: '#0F1923', fontWeight: 600, fontSize: 13, border: '1px solid #CBD5E1', cursor: 'pointer', fontFamily: 'var(--font-body)' } as CSSProperties,
  label: { fontSize: 13, fontWeight: 700, color: '#334155' } as CSSProperties,
  input: { minHeight: 46, padding: '8px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)', width: '100%', background: '#fff', boxSizing: 'border-box' } as CSSProperties,
  muted: { fontSize: 13, color: '#64748B' } as CSSProperties,
  section: { fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748B' } as CSSProperties,
  chip: (on: boolean): CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', minHeight: 38, padding: '0 14px', borderRadius: 999, fontSize: 13, fontWeight: on ? 700 : 500,
    textDecoration: 'none', cursor: 'pointer', background: on ? BLUE : '#fff', color: on ? '#fff' : '#0F1923', border: on ? `1px solid ${BLUE}` : '1px solid #CBD5E1', fontFamily: 'var(--font-body)',
  }),
  tag: (bg: string, color: string): CSSProperties => ({ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: 6, fontSize: 11.5, fontWeight: 700, background: bg, color }),
  tile: (size: number, bg = BLUE, color = '#fff'): CSSProperties => ({ width: size, height: size, borderRadius: Math.round(size / 4), background: bg, color, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: Math.round(size * 0.34), flex: 'none', fontFamily: 'var(--font-heading)' }),
}

const TILE_COLOURS: Array<[string, string]> = [[BLUE, '#fff'], ['#E6F0F9', '#0B5A96'], ['#FFF1E6', '#A34B00'], ['#E8F6EF', '#0E6B44'], ['#F3E8FF', '#6B21A8'], ['#FDF2F8', '#9D174D']]
export function tileColours(name: string): [string, string] {
  return TILE_COLOURS[Array.from(name).reduce((n, ch) => n + ch.charCodeAt(0), 0) % TILE_COLOURS.length]
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}

export function eventWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}
