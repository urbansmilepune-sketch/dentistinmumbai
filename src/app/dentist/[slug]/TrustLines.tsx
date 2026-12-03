// Quiet trust lines under the dentist's name (3 Dec 2026). Plain facts with
// a small green tick, no badge or card. See src/lib/trust/trustFacts.ts.
import type { TrustLine } from '@/lib/trust/trustFacts'

export default function TrustLines({ lines }: { lines: TrustLine[] }) {
  if (lines.length === 0) return null
  return (
    <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'grid', gap: 3 }}>
      {lines.map(l => (
        <li key={l.key} style={{ display: 'flex', alignItems: 'baseline', gap: 7, fontSize: 13.5, color: '#334155', lineHeight: 1.45, justifyContent: 'inherit' }}>
          <span aria-hidden style={{ color: '#047857', fontWeight: 800, flexShrink: 0 }}>✓</span>
          <span>{l.text}</span>
        </li>
      ))}
    </ul>
  )
}
