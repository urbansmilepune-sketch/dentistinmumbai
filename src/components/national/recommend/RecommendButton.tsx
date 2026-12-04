'use client'

// "Recommend" button and its sheet (screen 3 of the approved mockup,
// recommendations/mockup.html): have you used it, why, any connection.
// Signed-out dentists get a sign-in link. Dentists we have not checked yet
// see exactly what is stopping them and the next step (blockReason.ts).

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { blockReason, type RecommendGate } from './blockReason'

export type { RecommendAccess, RecommendGate } from './blockReason'

interface Mine { usedHow: string; reason: string; connection: string }

interface Props {
  itemType: 'event' | 'consultant' | 'product'
  itemId: string
  itemTitle: string
  /** "course", "event" or "consultant" */
  noun: string
  gate: RecommendGate
  mine: Mine | null
  usedOptions: Array<{ key: string; label: string }>
  connections: Array<{ key: string; label: string }>
  /** Page to come back to after sign-in. */
  next: string
  compact?: boolean
  /** Open the sheet straight away (just added this product). */
  autoOpen?: boolean
}

const MIN = 20
const MAX = 200

export default function RecommendButton({ itemType, itemId, itemTitle, noun, gate, mine, usedOptions, connections, next, compact, autoOpen }: Props) {
  const router = useRouter()
  const access = gate.access
  const [open, setOpen] = useState(!!autoOpen && !mine && access === 'yes')
  const [usedHow, setUsedHow] = useState(mine?.usedHow || '')
  const [reason, setReason] = useState(mine?.reason || '')
  const [connection, setConnection] = useState(mine?.connection || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<'saved' | 'withdrawn' | null>(null)

  const btn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: compact ? 38 : 44, padding: '0 14px',
    borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)', textDecoration: 'none',
    border: mine ? '1px solid #095C99' : '1px solid #CBD5E1', background: mine ? '#EAF6FF' : '#fff', color: mine ? '#095C99' : '#0F1923',
  }

  if (access === 'signin') return <a href={`/for-dentists/login?next=${encodeURIComponent(next)}`} style={btn}>Recommend</a>
  const blocked = blockReason(gate)
  if (blocked) return <BlockedRecommend reason={blocked} next={next} btn={btn} />

  async function save() {
    if (busy) return
    setErr('')
    if (!usedHow) { setErr(itemType === 'consultant' ? 'Say how you have worked with them.' : itemType === 'product' ? 'Say how long you have used it.' : 'Say whether you attended it.'); return }
    if (reason.trim().length < MIN) { setErr(`Write a real reason, at least ${MIN} characters.`); return }
    if (!connection) { setErr('Say whether you have any connection.'); return }
    setBusy(true)
    try {
      const res = await fetch('/api/recommendations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemType, itemId, usedHow, reason, connection }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); return }
      setDone('saved'); setOpen(false); router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function withdraw() {
    if (busy) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/recommendations', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemType, itemId }) })
      if (!res.ok) { setErr('Could not withdraw. Please try again.'); return }
      setDone('withdrawn'); setOpen(false); router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  const chip = (on: boolean): React.CSSProperties => ({
    minHeight: 38, padding: '6px 12px', borderRadius: 999, fontSize: 13.5, fontWeight: on ? 700 : 500, cursor: 'pointer', textAlign: 'left',
    border: on ? '1px solid #095C99' : '1px solid #CBD5E1', background: on ? '#EAF6FF' : '#fff', color: on ? '#095C99' : '#0F1923', fontFamily: 'var(--font-body)',
  })
  const label: React.CSSProperties = { fontSize: 13.5, fontWeight: 700, color: '#0F1923', margin: '0 0 6px', display: 'block' }
  const left = reason.trim().length

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setDone(null) }} style={btn}>
        {mine ? 'Recommended ✓' : 'Recommend'}
      </button>
      {done === 'saved' && !open && <span style={{ fontSize: 12.5, color: '#095C99', fontWeight: 600 }}>Thanks. Your recommendation is live.</span>}
      {done === 'withdrawn' && !open && <span style={{ fontSize: 12.5, color: '#475569', fontWeight: 600 }}>Withdrawn.</span>}

      {open && (
        <div role="dialog" aria-modal="true" aria-label={`Recommend this ${noun}`}
          onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
          style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto', borderRadius: '18px 18px 0 0', padding: '18px 16px calc(18px + env(safe-area-inset-bottom, 0px))', display: 'flex', flexDirection: 'column', gap: 16, fontFamily: 'var(--font-body)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18 }}>{mine ? 'Your Recommendation' : `Recommend this ${noun}`}</div>
                <div style={{ fontSize: 14, color: '#475569', overflowWrap: 'anywhere' }}>{itemTitle}</div>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" style={{ border: 'none', background: 'none', fontSize: 22, lineHeight: 1, cursor: 'pointer', color: '#475569', padding: 4 }}>×</button>
            </div>

            <div>
              <span style={label}>{itemType === 'consultant' ? 'How have you worked with them?' : itemType === 'product' ? 'How long have you used it in your clinic?' : 'Have you attended it?'}</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {usedOptions.map(u => <button key={u.key} type="button" onClick={() => setUsedHow(u.key)} style={chip(usedHow === u.key)}>{u.label}</button>)}
              </div>
              <div style={{ fontSize: 12, color: '#64748B', marginTop: 6 }}>{itemType === 'product' ? 'Only recommend what you have used yourself for at least 3 months.' : 'Only recommend what you have used yourself.'}</div>
            </div>

            <div>
              <label htmlFor={`rec-${itemId}`} style={label}>Why do you recommend it?</label>
              <textarea id={`rec-${itemId}`} value={reason} onChange={e => setReason(e.target.value.slice(0, MAX))} rows={3}
                placeholder={itemType === 'consultant' ? 'For example: on time, explains well to patients, clean work on impactions.' : itemType === 'product' ? 'For example: flows well into class V, polishes fast, no sensitivity complaints in 40+ cases.' : 'For example: small batch, hands-on on extracted teeth, instructor checked every step.'}
                style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #CBD5E1', borderRadius: 10, padding: '10px 12px', fontSize: 16, fontFamily: 'var(--font-body)', resize: 'vertical', color: '#0F1923' }} />
              <div style={{ fontSize: 12, color: left < MIN ? '#B45309' : '#64748B', textAlign: 'right' }}>{left < MIN ? `${MIN - left} more characters` : `${left} / ${MAX}`}</div>
            </div>

            <div>
              <span style={label}>Any connection with them?</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {connections.map(c => <button key={c.key} type="button" onClick={() => setConnection(c.key)} style={chip(connection === c.key)}>{c.label}</button>)}
              </div>
              <div style={{ fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 1.5 }}>Any connection is shown next to your name. &ldquo;They pay me&rdquo; is shown but not counted in the total.</div>
            </div>

            {err && <div role="alert" style={{ fontSize: 13.5, color: '#991B1B' }}>{err}</div>}

            <button type="button" onClick={save} disabled={busy}
              style={{ minHeight: 48, borderRadius: 10, border: 'none', background: '#095C99', color: '#fff', fontWeight: 700, fontSize: 15.5, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)', opacity: busy ? 0.7 : 1 }}>
              {busy ? 'Saving…' : mine ? 'Save Changes' : 'Post Recommendation'}
            </button>
            {mine && (
              <button type="button" onClick={withdraw} disabled={busy}
                style={{ minHeight: 40, borderRadius: 10, border: '1px solid #E2E8F0', background: '#fff', color: '#991B1B', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                Withdraw My Recommendation
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** Recommend button for a dentist who cannot recommend yet: says why, and what to do. */
function BlockedRecommend({ reason, next, btn }: { reason: NonNullable<ReturnType<typeof blockReason>>; next: string; btn: React.CSSProperties }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={btn}>Recommend</button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={reason.title}
          onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
          style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: 520, borderRadius: '18px 18px 0 0', padding: '18px 16px calc(18px + env(safe-area-inset-bottom, 0px))', display: 'flex', flexDirection: 'column', gap: 12, fontFamily: 'var(--font-body)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923' }}>{reason.title}</div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" style={{ border: 'none', background: 'none', fontSize: 22, lineHeight: 1, cursor: 'pointer', color: '#475569', padding: 4 }}>×</button>
            </div>
            <p style={{ margin: 0, fontSize: 14.5, color: '#334155', lineHeight: 1.55, overflowWrap: 'anywhere' }}>{reason.body}</p>
            <a href={`${reason.href}?next=${encodeURIComponent(next)}`}
              style={{ minHeight: 48, borderRadius: 10, background: '#095C99', color: '#fff', fontWeight: 700, fontSize: 15.5, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
              {reason.cta}
            </a>
            <button type="button" onClick={() => setOpen(false)}
              style={{ minHeight: 40, borderRadius: 10, border: '1px solid #E2E8F0', background: '#fff', color: '#475569', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
              Not now
            </button>
          </div>
        </div>
      )}
    </>
  )
}
