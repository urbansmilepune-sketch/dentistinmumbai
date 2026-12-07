'use client'

// Poll inside a community post: tap to vote (or change your vote); results show after voting.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { BLUE } from './styles'

export default function PollBox({ postId, options, counts, myVote, canVote }: { postId: string; options: string[]; counts: number[]; myVote: number | null; canVote: boolean }) {
  const router = useRouter()
  const [mine, setMine] = useState<number | null>(myVote)
  const [tally, setTally] = useState(counts)
  const [busy, setBusy] = useState(false)
  const total = tally.reduce((a, b) => a + b, 0)
  const showResults = mine !== null || !canVote

  async function pick(i: number) {
    if (!canVote || busy || i === mine) return
    setBusy(true)
    const prev = mine
    setMine(i)
    setTally(t => t.map((n, j) => n + (j === i ? 1 : 0) - (j === prev ? 1 : 0)))
    const res = await fetch(`/api/community-posts/${postId}/vote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ option: i }) }).catch(() => null)
    if (!res?.ok) { setMine(prev); setTally(counts) } else router.refresh()
    setBusy(false)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {options.map((o, i) => {
        const pct = total ? Math.round((tally[i] / total) * 100) : 0
        return (
          <button key={i} type="button" onClick={() => pick(i)} disabled={!canVote} aria-pressed={mine === i}
            style={{ position: 'relative', overflow: 'hidden', minHeight: 42, borderRadius: 8, border: mine === i ? `1.5px solid ${BLUE}` : '1px solid #CBD5E1', background: '#fff', textAlign: 'left', padding: '0 12px', cursor: canVote ? 'pointer' : 'default', fontFamily: 'var(--font-body)', fontSize: 14, color: '#0F1923' }}>
            {showResults && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, width: `${pct}%`, background: mine === i ? '#D6E8F7' : '#EEF2F6' }} />}
            <span style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span>{o}</span>{showResults && <b>{pct}%</b>}
            </span>
          </button>
        )
      })}
      <span style={{ fontSize: 12.5, color: '#64748B' }}>{total} vote{total === 1 ? '' : 's'}{mine === null && canVote ? ' · vote to see results' : ''}</span>
    </div>
  )
}
