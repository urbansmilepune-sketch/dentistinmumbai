// Shared by server pages and the client feed: keep it free of server imports.

const TILES = {
  course: { bg: '#1877F2', t: 'CRS' },
  event: { bg: '#0369A1', t: 'EVT' },
  consultant: { bg: '#7C3AED', t: 'DR' },
  product: { bg: '#475569', t: 'PRD' },
} as const

/** Small coloured square marking what kind of thing is recommended. */
export default function ItemTile({ kind, size = 40 }: { kind: keyof typeof TILES; size?: number }) {
  const t = TILES[kind]
  return (
    <span style={{ width: size, height: size, borderRadius: 8, flex: 'none', display: 'grid', placeItems: 'center', fontSize: size > 38 ? 11 : 10.5, fontWeight: 800, color: '#fff', background: t.bg }}>{t.t}</span>
  )
}
