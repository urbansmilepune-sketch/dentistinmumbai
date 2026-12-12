'use client'

// Apply to a job (dentist jobs board, 4 Dec 2026): the dentist's profile +
// a short note go to the clinic as a private DentistIn message. Their phone
// number goes only if they tick it.
import { useState } from 'react'
import Link from 'next/link'

type State =
  | { kind: 'signin'; next: string }
  | { kind: 'owner'; jobId: string }
  | { kind: 'closed'; reason: string }
  | { kind: 'applied'; conversationId: string | null; status?: string; appId?: string; observership?: boolean; startLine?: string }
  | { kind: 'apply'; jobId: string; clinic: string; observership?: boolean }

const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 46, padding: '0 18px', borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }
const ghost: React.CSSProperties = { ...btn, background: '#fff', color: '#0F1923', border: '1px solid #CBD5E1' }

export default function ApplyBox({ initial }: { initial: State }) {
  const [state, setState] = useState<State>(initial)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [sharePhone, setSharePhone] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [today] = useState(() => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (state.kind === 'signin') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={`/for-dentists/login?next=${encodeURIComponent(state.next)}`} style={btn}>Sign In to Apply</Link>
          <Link href="/for-dentists/register" style={ghost}>Join Free</Link>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>Applying sends your DentistIn profile to the clinic. It&apos;s free.</p>
      </div>
    )
  }
  if (state.kind === 'owner') {
    return <Link href={`/jobs/mine/${state.jobId}`} style={{ ...btn, alignSelf: 'flex-start' }}>See Applicants</Link>
  }
  if (state.kind === 'closed') {
    return <p style={{ margin: 0, fontSize: 15, color: '#92400E', background: '#FEF3C7', borderRadius: 10, padding: '10px 12px' }}>{state.reason}</p>
  }
  if (state.kind === 'applied') {
    const obsText = state.status === 'completed' ? '✓ Completed' : state.status === 'accepted' ? `✓ Accepted${state.startLine ? `, starts ${state.startLine}` : ''}` : state.status === 'not_suitable' || state.status === 'closed' ? 'Not available this time' : `✓ Requested${state.startLine ? ` for ${state.startLine}` : ''}, waiting for the clinic`
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 700, color: '#166534' }}>{state.observership ? obsText : '✓ You applied'}</span>
        {state.observership && state.status === 'completed' && state.appId && <Link href={`/observership/${state.appId}`} style={btn}>See Certificate</Link>}
        {state.conversationId && <Link href={`/messages/${state.conversationId}`} style={ghost}>Open Chat</Link>}
      </div>
    )
  }
  const obs = !!state.observership

  const jobId = state.jobId
  async function send() {
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/jobs/${jobId}/apply`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note, sharePhone, startDate: obs ? startDate : undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) { setError(data.error || 'Could not send. Please try again.'); return }
      setState({ kind: 'applied', conversationId: data.conversationId || null, status: 'new', observership: obs, startLine: obs ? new Date(startDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : undefined })
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setOpen(true)} style={obs ? { ...btn, background: '#EF8232' } : btn}>{obs ? 'Request Observership' : 'Apply'}</button>
      </div>
    )
  }
  return (
    <section style={{ background: '#fff', border: '1px solid #CBD5E1', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontWeight: 800, fontSize: 16 }}>{obs ? `Request an observership at ${state.clinic}` : `Apply to ${state.clinic}`}</div>
      <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>Your dentistIN profile goes with your note, as a private message.</p>
      {obs && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 700, color: '#475569' }}>
          Pick Your Start Date
          <input type="date" required min={today} value={startDate} onChange={e => setStartDate(e.target.value)}
            style={{ minHeight: 46, padding: '8px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)' }} />
        </label>
      )}
      <label htmlFor="apply-note" style={{ fontSize: 13, fontWeight: 700, color: '#475569' }}>{obs ? 'Why You Want to Observe (optional)' : 'Note to the Clinic'}</label>
      <textarea id="apply-note" value={note} maxLength={1000} rows={4} onChange={e => setNote(e.target.value)}
        placeholder={obs ? 'e.g. Final-year BDS, keen on endo. I would like to watch rotary cases and learn your workflow.' : "e.g. I've done 2 years as an associate in Aundh, comfortable with rotary endo. Can join from 1 Jan."}
        style={{ padding: '10px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)', resize: 'vertical' }} />
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, cursor: 'pointer' }}>
        <input type="checkbox" checked={sharePhone} onChange={e => setSharePhone(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1, flex: 'none' }} />
        <span><b>Share my phone number with this clinic</b><br /><span style={{ fontSize: 13, color: '#475569' }}>Off by default. They can still message you here.</span></span>
      </label>
      {error && <div role="alert" style={{ fontSize: 14, color: '#B91C1C', fontWeight: 600 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" disabled={busy || (obs && !startDate)} onClick={send} style={btn}>{busy ? 'Sending…' : obs ? 'Send Request' : 'Send Application'}</button>
        <button type="button" onClick={() => setOpen(false)} style={ghost}>Cancel</button>
      </div>
    </section>
  )
}
