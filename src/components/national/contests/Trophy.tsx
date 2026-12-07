// Gold trophy under a spotlight for the Contests stage band (redesign
// approved by Ashish 7 Dec 2026). Pure SVG, no data, decorative only.
export default function Trophy({ month }: { month: string }) {
  const stars = [[22, 40], [64, 120], [96, 18], [330, 30], [366, 96], [300, 150], [40, 180], [356, 190], [140, 14], [268, 8], [12, 110], [388, 150]]
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <defs>
        <linearGradient id="ct-gold" x1="0" x2="1"><stop offset="0" stopColor="#F6D27A" /><stop offset=".55" stopColor="#E0A526" /><stop offset="1" stopColor="#A8740C" /></linearGradient>
        <linearGradient id="ct-spot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <path className="ct-beam" d="M170 0 L230 0 L330 300 L70 300 Z" fill="url(#ct-spot)" />
      {stars.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2 : 1.2} fill="#fff" opacity={i % 2 ? 0.5 : 0.8} />)}
      <ellipse cx="200" cy="292" rx="120" ry="10" fill="#000" opacity=".25" />
      <rect x="135" y="252" width="130" height="40" rx="4" fill="#0a2a4c" />
      <rect x="135" y="252" width="130" height="6" fill="#16508a" />
      <text x="200" y="279" textAnchor="middle" fontFamily="var(--font-heading), sans-serif" fontWeight="800" fontSize="13" fill="#F6D27A">{month.toUpperCase()}</text>
      <rect x="165" y="228" width="70" height="24" rx="3" fill="url(#ct-gold)" />
      <rect x="190" y="180" width="20" height="50" fill="url(#ct-gold)" />
      <path d="M110 70 Q90 70 92 100 Q96 140 150 150" fill="none" stroke="url(#ct-gold)" strokeWidth="12" />
      <path d="M290 70 Q310 70 308 100 Q304 140 250 150" fill="none" stroke="url(#ct-gold)" strokeWidth="12" />
      <path d="M120 50 L280 50 Q284 150 200 185 Q116 150 120 50 Z" fill="url(#ct-gold)" />
      <path d="M140 60 Q142 130 186 168" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="6" strokeLinecap="round" />
      <path d="M200 82 C188 82 180 90 180 104 C180 124 188 140 192 150 C194 156 198 156 199 148 L200 136 L201 148 C202 156 206 156 208 150 C212 140 220 124 220 104 C220 90 212 82 200 82 Z" fill="#0B3F73" opacity=".85" />
    </svg>
  )
}
