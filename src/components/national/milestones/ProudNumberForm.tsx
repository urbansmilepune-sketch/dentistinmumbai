'use client'

// "A Number I'm Proud Of" on /milestones (Milestones part 3, 6 Dec 2026).
// Pick the treatment, type the number and the time. Or, where we can, use
// the Verified count of cases they posted on DentistIn. Dentists only.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PROUD_MAX, PROUD_OTHER_MAX, PROUD_PERIODS, PROUD_TREATMENTS, proudTitle, verifiedTitle, type ProudPeriod } from '@/lib/proudNumbers'
import { FIRST_NOTE_MAX } from '@/lib/careerFirsts'

export default function ProudNumberForm({ today }: { today: string }) {
  const router = useRouter()
  const [key, setKey] = useState('')
  const [other, setOther] = useState('')
  const [n, setN] = useState('')
  const [period, setPeriod] = useState<ProudPeriod>('all')
  const [verified, setVerified] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [posted, setPosted] = useState('')
  const t = PROUD_TREATMENTS.find(x => x.key === key)
  const canVerify = !!t?.specialty && period !== 'day'

  // Ask how many approved cases a Verified number would count.
  function refreshCount(nextKey: string, nextPeriod: ProudPeriod) {
    setCount(null)
    const tt = PROUD_TREATMENTS.find(x => x.key === nextKey)
    if (!tt?.specialty || nextPeriod === 'day') { setVerified(false); return }
    fetch(`/api/milestones?count=${encodeURIComponent(tt.key)}&period=${nextPeriod}`)
      .then(r => r.json()).then(d => setCount(typeof d?.count === 'number' ? d.count : 0)).catch(() => setCount(0))
  }

  const useVerified = verified && canVerify && (count ?? 0) > 0
  const title = !t ? null : useVerified ? verifiedTitle(t.key, count ?? 0, period, today) : proudTitle(t.key, Number(n.replace(/,/g, '')), period, today, other)

  async function post(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !title || !t) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/milestones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'number', treatment: t.key, n: Number(n.replace(/,/g, '')), period, other, note, verified: useVerified }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not post. Please try again.'); return }
      setPosted(title)
      router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  if (posted) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div role="status" style={{ fontSize: 15, fontWeight: 700, color: '#047857' }}>Posted: {posted}</div>
        <div style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>Colleagues can congratulate you now. Numbers stay with dentists only, so there is no status card for patients.</div>
        <button type="button" onClick={() => { setPosted(''); setKey(''); setN(''); setOther(''); setNote(''); setVerified(false) }}
          style={{ alignSelf: 'flex-start', minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
          Add Another
        </button>
      </div>
    )
  }

  const lbl: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: '#0F1923' }
  const input: React.CSSProperties = { minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 15, fontFamily: 'var(--font-body)', color: '#0F1923', background: '#fff', width: '100%', boxSizing: 'border-box' }
  const chip = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: '0 14px', borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)', border: on ? '1px solid #0B6FB8' : '1px solid #CBD5E1', background: on ? '#0B6FB8' : '#fff', color: on ? '#fff' : '#0F1923' })
  const radio = (on: boolean): React.CSSProperties => ({ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12, border: on ? '2px solid #0B6FB8' : '1px solid #CBD5E1', background: '#fff', cursor: 'pointer' })
  return (
    <form onSubmit={post} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend style={{ ...lbl, marginBottom: 8 }}>Treatment</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {PROUD_TREATMENTS.map(x => <button key={x.key} type="button" aria-pressed={key === x.key} onClick={() => { setKey(x.key); setErr(''); refreshCount(x.key, period) }} style={chip(key === x.key)}>{x.label}</button>)}
        </div>
      </fieldset>
      {t && (
        <>
          {t.key === 'other' && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={lbl}>What did you do?</span>
              <input value={other} onChange={e => setOther(e.target.value)} maxLength={PROUD_OTHER_MAX} placeholder="e.g. sinus lifts" style={input} />
            </label>
          )}
          <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend style={{ ...lbl, marginBottom: 8 }}>When</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {PROUD_PERIODS.map(p => <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => { setPeriod(p.key); refreshCount(key, p.key) }} style={chip(period === p.key)}>{p.label}</button>)}
            </div>
          </fieldset>
          <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <legend style={{ ...lbl, marginBottom: 8 }}>The Number</legend>
            <label style={radio(!useVerified)}>
              <input type="radio" name="proof" checked={!useVerified} onChange={() => setVerified(false)} style={{ width: 18, height: 18, marginTop: 2 }} />
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>I&apos;ll type it <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: '#EEF2F7', color: '#4A5B70', marginLeft: 4 }}>Self-Declared</span></span>
                <input inputMode="numeric" aria-label="Number" value={n} onFocus={() => setVerified(false)} onChange={e => setN(e.target.value.replace(/[^\d,]/g, '').slice(0, 7))} placeholder="e.g. 300" style={{ ...input, maxWidth: 160 }} />
              </span>
            </label>
            {canVerify && (
              <label style={{ ...radio(useVerified), opacity: (count ?? 0) > 0 ? 1 : 0.6 }}>
                <input type="radio" name="proof" checked={useVerified} disabled={!(count && count > 0)} onChange={() => setVerified(true)} style={{ width: 18, height: 18, marginTop: 2 }} />
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>Count my DentistIn cases <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: '#DCFCE7', color: '#166534', marginLeft: 4 }}>Verified</span></span>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#64748B', marginTop: 2, lineHeight: 1.4 }}>
                    {count === null ? 'Counting…' : count > 0 ? `You have shared ${count} approved case${count === 1 ? '' : 's'} of this kind. We show ${count}.` : 'No approved cases of this kind yet. Post your cases to get a Verified number.'}
                  </span>
                </span>
              </label>
            )}
          </fieldset>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={lbl}>Say A Few Words (Optional)</span>
            <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={FIRST_NOTE_MAX} rows={2} placeholder="Thank the colleagues who referred cases" style={{ ...input, padding: '10px 12px', lineHeight: 1.45, resize: 'vertical' }} />
          </label>
          <div style={{ background: '#EEF4FB', borderRadius: 12, padding: '10px 12px', fontSize: 14, color: '#0F1923' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#0B6FB8', display: 'block' }}>Your Post</span>
            {title || `Type a number from 1 to ${PROUD_MAX.toLocaleString('en-IN')}`}
          </div>
          <div style={{ fontSize: 12.5, color: '#23486B', background: '#F1F7FD', borderRadius: 10, padding: '8px 10px', lineHeight: 1.45 }}>
            Seen by dentists only. Treatment numbers stay off patient pages and city sites, to keep clear of Dental Council advertising rules.
          </div>
          <button type="submit" disabled={busy || !title}
            style={{ minHeight: 48, borderRadius: 12, border: 'none', background: '#0B6FB8', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', opacity: busy || !title ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
            Post Milestone
          </button>
        </>
      )}
      {err && <div role="alert" style={{ fontSize: 14, color: '#991B1B' }}>{err}</div>}
    </form>
  )
}
