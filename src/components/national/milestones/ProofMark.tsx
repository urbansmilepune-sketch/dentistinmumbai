// Self-Declared / Verified mark on number milestones (part 3, 6 Dec 2026).
export default function ProofMark({ proof }: { proof: string | null | undefined }) {
  if (proof !== 'self' && proof !== 'verified') return null
  const v = proof === 'verified'
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6, marginLeft: 6, verticalAlign: 'middle',
      background: v ? '#DCFCE7' : '#EEF2F7', color: v ? '#166534' : '#4A5B70' }}>
      {v ? 'Verified' : 'Self-Declared'}
    </span>
  )
}
