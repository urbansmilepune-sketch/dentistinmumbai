'use client'

// A clinic's job: applicants (New / Shortlisted / Not Suitable), Message,
// Shortlist, Not Suitable (sends a polite note), and the job's own actions:
// Edit, Pause / Resume, Keep Open 30 More Days, Close. Dentist jobs board,
// 4 Dec 2026.
import { useState } from 'react'
import Link from 'next/link'
import type { Applicant, JobView } from '@/lib/jobs'

const CLOSE = [
  { slug: 'filled_here', label: 'Filled through DentistIn' },
  { slug: 'filled_elsewhere', label: 'Filled elsewhere' },
  { slug: 'not_hiring', label: 'No longer hiring' },
]
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 14px', borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 14, textDecoration: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }
const ghost: React.CSSProperties = { ...btn, background: '#fff', color: '#0F1923', border: '1px solid #CBD5E1' }
const tab = (on: boolean): React.CSSProperties => ({ minHeight: 40, padding: '0 14px', borderRadius: 999, fontSize: 14, fontWeight: 700, cursor: 'pointer', border: `1px solid ${on ? '#0F172A' : '#E2E8F0'}`, background: on ? '#0F172A' : '#fff', color: on ? '#fff' : '#0F1923', fontFamily: 'var(--font-body)' })

export default function ApplicantsManager({ job: initialJob, applicants: initialApps, posted }: { job: JobView; applicants: Applicant[]; posted: number | null }) {
  const [job, setJob] = useState(initialJob)
  const [apps, setApps] = useState(initialApps)
  const [view, setView] = useState<'new' | 'shortlisted' | 'not_suitable'>('new')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const [reason, setReason] = useState('filled_here')
  const [hiredId, setHiredId] = useState(initialApps[0]?.dentist.id || '')
  const [now] = useState(() => Date.now())

  const obs = !!job.observership
  const waiting = apps.filter(a => a.status === 'new' || a.status === 'shortlisted').length
  const inView = (a: Applicant, k: typeof view) => k === 'new' ? a.status === 'new'
    : k === 'shortlisted' ? ['shortlisted', 'hired', 'accepted', 'completed'].includes(a.status)
    : a.status === 'not_suitable' || a.status === 'closed'
  const list = apps.filter(a => inView(a, view))
  const count = (k: typeof view) => apps.filter(a => inView(a, k)).length
  const fmt = (d: string | null) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

  async function appAction(id: string, action: 'shortlist' | 'not_suitable' | 'undo' | 'accept' | 'complete') {
    setBusy(id); setError('')
    try {
      const res = await fetch(`/api/jobs/applications/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) { setError(data.error || 'Could not save.'); return }
      setApps(p => p.map(a => a.id === id ? { ...a, status: data.status } : a))
    } catch { setError('Network error. Please try again.') } finally { setBusy(null) }
  }

  async function jobAct(action: 'pause' | 'resume' | 'renew' | 'close') {
    setBusy(action); setError('')
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'close' ? { action, reason, hiredId: reason === 'filled_here' ? hiredId : null } : { action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) { setError(data.error || 'Could not save.'); return }
      setJob(data.job)
      if (action === 'close') {
        setClosing(false)
        setApps(p => p.map(a => (a.status === 'new' || a.status === 'shortlisted') ? (reason === 'filled_here' && a.dentist.id === hiredId ? { ...a, status: 'hired' } : { ...a, status: 'closed' }) : a))
      }
    } catch { setError('Network error. Please try again.') } finally { setBusy(null) }
  }

  const statusText = job.open ? 'Open' : job.status === 'paused' ? 'Paused' : job.status === 'filled' ? 'Filled' : 'Closed'
  const closesIn = Math.max(0, Math.ceil((new Date(job.expiresAt).getTime() - now) / 86400000))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {posted !== null && (
        <div role="status" style={{ background: '#DCFCE7', color: '#166534', borderRadius: 12, padding: '12px 14px', fontSize: 15, fontWeight: 600 }}>
          {obs ? 'Your observership is live. Share the link with colleagues and students.' : <>Your job is live.</>}{obs ? '' : posted > 0 ? ` ${posted} dentist${posted === 1 ? '' : 's'} with Open to Work will get an alert.` : ' We’ll alert Open to Work dentists in your city as they turn it on.'}
        </div>
      )}
      <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <Link href={job.href} style={{ fontWeight: 800, fontSize: 18, color: '#0F1923' }}>{job.title}</Link>
          <span style={{ fontSize: 13, fontWeight: 700, color: job.open ? '#166534' : '#92400E' }}>{statusText}{job.open ? ` · closes in ${closesIn} day${closesIn === 1 ? '' : 's'}` : ''}</span>
        </div>
        <div style={{ fontSize: 14, color: '#166534', fontWeight: 700 }}>{job.payLine}</div>
        <div style={{ fontSize: 14, color: '#475569' }}>{job.jobTypeLabel}{obs ? ' per visit' : ''} · {job.timeLine} · {job.place}</div>
        {job.status !== 'removed' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            <Link href={`/jobs/new?edit=${job.id}`} style={ghost}>Edit</Link>
            {job.status === 'open' && <button type="button" style={ghost} disabled={!!busy} onClick={() => jobAct('pause')}>Pause</button>}
            {(job.status === 'paused' || job.status === 'filled' || job.status === 'closed' || !job.open) && <button type="button" style={ghost} disabled={!!busy} onClick={() => jobAct('resume')}>{job.status === 'paused' ? 'Resume' : 'Reopen for 30 Days'}</button>}
            {job.open && closesIn <= 7 && <button type="button" style={ghost} disabled={!!busy} onClick={() => jobAct('renew')}>Keep Open 30 More Days</button>}
            {(job.status === 'open' || job.status === 'paused') && <button type="button" style={btn} onClick={() => setClosing(true)}>Close Job</button>}
          </div>
        )}
      </section>

      {closing && (
        <section role="dialog" aria-label="Close this job" style={{ background: '#fff', border: '2px solid #1877F2', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 16 }}>Close this job</div>
          <div style={{ fontSize: 14, color: '#475569' }}>{waiting} applicant{waiting === 1 ? '' : 's'} still waiting will get a polite note that the job is closed.</div>
          {CLOSE.map(c => (
            <label key={c.slug} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 15, minHeight: 40, cursor: 'pointer' }}>
              <input type="radio" name="close-reason" checked={reason === c.slug} onChange={() => setReason(c.slug)} style={{ width: 20, height: 20 }} />{c.label}
            </label>
          ))}
          {reason === 'filled_here' && apps.length > 0 && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 700, color: '#475569' }}>
              Who joined?
              <select value={hiredId} onChange={e => setHiredId(e.target.value)} style={{ minHeight: 44, fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', padding: '0 10px' }}>
                {apps.map(a => <option key={a.id} value={a.dentist.id}>{a.dentist.name}</option>)}
              </select>
            </label>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={btn} disabled={!!busy} onClick={() => jobAct('close')}>{busy === 'close' ? 'Closing…' : 'Close Job'}</button>
            <button type="button" style={ghost} onClick={() => setClosing(false)}>Cancel</button>
          </div>
        </section>
      )}

      {error && <div role="alert" style={{ color: '#B91C1C', fontWeight: 600, fontSize: 14 }}>{error}</div>}

      <div role="tablist" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" role="tab" aria-selected={view === 'new'} style={tab(view === 'new')} onClick={() => setView('new')}>{obs ? 'Requests' : 'New'} · {count('new')}</button>
        <button type="button" role="tab" aria-selected={view === 'shortlisted'} style={tab(view === 'shortlisted')} onClick={() => setView('shortlisted')}>{obs ? 'Accepted' : 'Shortlisted'} · {count('shortlisted')}</button>
        <button type="button" role="tab" aria-selected={view === 'not_suitable'} style={tab(view === 'not_suitable')} onClick={() => setView('not_suitable')}>Not Suitable · {count('not_suitable')}</button>
      </div>

      {list.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, fontSize: 15, color: '#475569' }}>
          {obs ? (view === 'new' ? (apps.length ? 'No new requests. Check Accepted.' : 'No requests yet. Share the observership link with colleagues and students.') : 'Nobody here yet.')
            : view === 'new' ? (apps.length ? 'No new applicants. Check Shortlisted.' : 'No applicants yet. Open to Work dentists nearby get an alert; share the job link with colleagues too.') : 'Nobody here yet.'}
        </div>
      ) : list.map(a => (
        <article key={a.id} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div aria-hidden style={{ width: 44, height: 44, borderRadius: '50%', background: '#15803D', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, overflow: 'hidden', flex: 'none' }}>
              {a.dentist.photo ? <img src={a.dentist.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : a.dentist.name.replace(/^Dr\.?\s*/, '').split(' ').map(w => w[0]).slice(0, 2).join('')}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Link href={`/professional/${a.dentist.slug}`} style={{ fontWeight: 800, color: '#0F1923' }}>{a.dentist.name}</Link>
              {a.dentist.verified && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, background: '#D9EDFB', color: '#1877F2', borderRadius: 6, padding: '1px 6px' }}>Reg. Verified</span>}
              <div style={{ fontSize: 13, color: '#475569' }}>{a.dentist.line || 'Dentist'} · {obs ? 'asked' : 'applied'} {a.ago.toLowerCase()}</div>
              {obs && a.startDate && <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>Wants to start {fmt(a.startDate)}</div>}
            </div>
            {a.status === 'hired' && <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>Joined</span>}
            {a.status === 'accepted' && <span style={{ fontSize: 12, fontWeight: 700, color: '#1877F2' }}>Accepted</span>}
            {a.status === 'completed' && <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>Completed</span>}
          </div>
          {a.note && <p style={{ margin: 0, fontSize: 14, color: '#334155', whiteSpace: 'pre-wrap' }}>“{a.note}”</p>}
          {a.dentist.phone && <div style={{ fontSize: 14 }}>Shared their number: <a href={`tel:${a.dentist.phone}`} style={{ fontWeight: 700 }}>{a.dentist.phone}</a></div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {a.conversationId ? <Link href={`/messages/${a.conversationId}`} style={btn}>Message</Link> : <Link href={`/messages/to/${a.dentist.slug}`} style={btn}>Message</Link>}
            {obs && a.status === 'new' && <button type="button" style={{ ...btn, background: '#EF8232' }} disabled={busy === a.id} onClick={() => appAction(a.id, 'accept')}>Accept</button>}
            {obs && a.status === 'accepted' && <button type="button" style={ghost} disabled={busy === a.id} onClick={() => appAction(a.id, 'complete')}>Mark Completed</button>}
            {obs && a.status === 'completed' && <Link href={`/observership/${a.id}`} style={ghost}>Certificate</Link>}
            {!obs && a.status === 'new' && <button type="button" style={ghost} disabled={busy === a.id} onClick={() => appAction(a.id, 'shortlist')}>Shortlist</button>}
            {a.status === 'shortlisted' && <button type="button" style={ghost} disabled={busy === a.id} onClick={() => appAction(a.id, 'undo')}>Move to New</button>}
            {(a.status === 'new' || a.status === 'shortlisted') && <button type="button" style={{ ...ghost, color: '#B91C1C' }} disabled={busy === a.id} onClick={() => appAction(a.id, 'not_suitable')}>Not Suitable</button>}
          </div>
        </article>
      ))}
      <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>{obs ? 'Accept sends the date and clinic rules in the chat. After the visit, Mark Completed makes their certificate. Not Suitable sends a polite note.' : 'Not Suitable sends a polite “the clinic has moved ahead with others” note. No reason is shown.'}</p>
    </div>
  )
}
