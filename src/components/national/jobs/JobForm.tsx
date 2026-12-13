'use client'

// Post a Job / Edit Job (dentist jobs board, 4 Dec 2026). Working days,
// hours and a salary range are required; the clinic, area and city come
// from the dentist's clinic profile. No phone number on the post.
import { useState } from 'react'
import { useRouter } from 'next/navigation'

type Opt = { slug: string; label: string }
export interface JobFormValues {
  role: string; specialty: string; experience: string; jobType: string
  workDays: number[]; startTime: string; endTime: string
  payUnit: string; payMin: string; payMax: string; negotiable: boolean
  about: string; whatsappAlerts: boolean
  // Observership (12 Dec 2026)
  obsOpenTo: string; obsDays: string; obsSeats: string; free: boolean; fee: string
}

const DAYS = [{ d: 1, l: 'Mon' }, { d: 2, l: 'Tue' }, { d: 3, l: 'Wed' }, { d: 4, l: 'Thu' }, { d: 5, l: 'Fri' }, { d: 6, l: 'Sat' }, { d: 0, l: 'Sun' }]
const chip = (on: boolean): React.CSSProperties => ({
  minHeight: 40, padding: '0 14px', borderRadius: 999, fontSize: 14, fontWeight: on ? 700 : 500, cursor: 'pointer',
  border: `1.5px solid ${on ? '#0F172A' : '#CBD5E1'}`, background: on ? '#0F172A' : '#fff', color: on ? '#fff' : '#0F1923', fontFamily: 'var(--font-body)',
})
const lbl: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: '#334155' }
const input: React.CSSProperties = { minHeight: 46, padding: '8px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)', width: '100%', background: '#fff' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, padding: '0 20px', borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 16, border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }

export default function JobForm({ options, clinicLine, initial, jobId, openSeekers }: {
  options: { roles: Opt[]; specialties: Opt[]; experience: Opt[]; jobTypes: Opt[]; payUnits: Opt[]; obsOpenTo: Opt[] }
  clinicLine: string
  initial?: JobFormValues
  jobId?: string
  openSeekers?: number
}) {
  const router = useRouter()
  const [v, setV] = useState<JobFormValues>(initial || {
    role: 'associate', specialty: 'general', experience: '1-3', jobType: 'full_time',
    workDays: [1, 2, 3, 4, 5, 6], startTime: '10:00', endTime: '19:00',
    payUnit: 'month', payMin: '', payMax: '', negotiable: false, about: '', whatsappAlerts: true,
    obsOpenTo: 'both', obsDays: '3', obsSeats: '2', free: true, fee: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof JobFormValues>(k: K, val: JobFormValues[K]) => setV(p => ({ ...p, [k]: val }))
  const share = v.payUnit === 'share'
  const obs = v.role === 'observership'
  const num = (t: string) => Number(String(t).replace(/[^\d.]/g, ''))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const res = await fetch(jobId ? `/api/jobs/${jobId}` : '/api/jobs', {
        method: jobId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...v, payMin: num(v.payMin), payMax: num(v.payMax), obsDays: num(v.obsDays), obsSeats: v.obsSeats ? num(v.obsSeats) : null, fee: v.free ? 0 : num(v.fee) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) { setError(data.error || 'Could not save. Please try again.'); return }
      router.push(jobId ? `/jobs/mine/${jobId}` : `/jobs/mine/${data.job.id}?posted=${data.matched || 0}`)
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const group = (label: string, list: Opt[], key: 'role' | 'specialty' | 'experience' | 'jobType' | 'payUnit' | 'obsOpenTo') => (
    <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <legend style={{ ...lbl, marginBottom: 8 }}>{label}</legend>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {list.map(o => <button key={o.slug} type="button" aria-pressed={v[key] === o.slug} onClick={() => set(key, o.slug)} style={chip(v[key] === o.slug)}>{o.label}</button>)}
      </div>
    </fieldset>
  )

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {group('Role', options.roles, 'role')}
      {group(obs ? 'What They Will Watch' : 'Specialisation', options.specialties, 'specialty')}
      {obs ? (
        <>
          {group('Open To', options.obsOpenTo, 'obsOpenTo')}
          <div style={{ display: 'flex', gap: 10 }}>
            <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}><span style={lbl}>Days per Visit</span>
              <input inputMode="numeric" required value={v.obsDays} onChange={e => set('obsDays', e.target.value)} style={input} /></label>
            <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}><span style={lbl}>Seats per Month (optional)</span>
              <input inputMode="numeric" value={v.obsSeats} onChange={e => set('obsSeats', e.target.value)} style={input} /></label>
          </div>
        </>
      ) : (
        <>
          {group('Experience', options.experience, 'experience')}
          {group('Type', options.jobTypes, 'jobType')}
        </>
      )}

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ ...lbl, marginBottom: 8 }}>{obs ? 'Days You Take Observers' : 'Working Days'}</legend>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {DAYS.map(({ d, l }) => {
            const on = v.workDays.includes(d)
            return <button key={d} type="button" aria-pressed={on} onClick={() => set('workDays', on ? v.workDays.filter(x => x !== d) : [...v.workDays, d])} style={chip(on)}>{l}</button>
          })}
        </div>
      </fieldset>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={lbl}>{obs ? 'Timing' : 'Working Hours'}</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <label style={{ flex: 1 }}><span className="sr-only">From</span><input type="time" required value={v.startTime} onChange={e => set('startTime', e.target.value)} style={input} aria-label="From" /></label>
          <span style={{ color: '#64748B' }}>to</span>
          <label style={{ flex: 1 }}><span className="sr-only">To</span><input type="time" required value={v.endTime} onChange={e => set('endTime', e.target.value)} style={input} aria-label="To" /></label>
        </div>
      </div>

      {obs ? (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ ...lbl, marginBottom: 8 }}>Fee, Your Choice</legend>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" aria-pressed={v.free} onClick={() => set('free', true)} style={chip(v.free)}>Free</button>
            <button type="button" aria-pressed={!v.free} onClick={() => set('free', false)} style={chip(!v.free)}>Paid</button>
          </div>
          {!v.free && <input inputMode="numeric" required value={v.fee} onChange={e => set('fee', e.target.value)} placeholder="₹ per visit" aria-label="Fee per visit" style={input} />}
          <span style={{ fontSize: 12, color: '#64748B' }}>{v.free ? 'Free for the observer.' : 'Paid to you at the clinic. dentistIN takes nothing.'}</span>
          <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 12, fontSize: 14, color: '#334155' }}>
            <b>Clinic rules, always shown to observers</b><br />✓ No photos of patients · ✓ Watch only, no treatment · ✓ Patients are asked before an observer sits in
          </div>
        </fieldset>
      ) : (
        <>
          {group('Salary Range', options.payUnits, 'payUnit')}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input inputMode="numeric" required value={v.payMin} onChange={e => set('payMin', e.target.value)} placeholder={share ? 'From %' : 'From ₹'} aria-label="Salary from" style={input} />
            <span style={{ color: '#64748B' }}>to</span>
            <input inputMode="numeric" required value={v.payMax} onChange={e => set('payMax', e.target.value)} placeholder={share ? 'To %' : 'To ₹'} aria-label="Salary to" style={input} />
          </div>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 15, cursor: 'pointer' }}>
            <input type="checkbox" checked={v.negotiable} onChange={e => set('negotiable', e.target.checked)} style={{ width: 20, height: 20 }} />
            Negotiable for the right person
          </label>
        </>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label htmlFor="job-about" style={lbl}>{obs ? 'What They Will See (optional)' : 'About the Job (optional)'}</label>
        <textarea id="job-about" rows={4} maxLength={1500} value={v.about} onChange={e => set('about', e.target.value)}
          placeholder="e.g. Rotary endo, crowns, basic extractions. Implant cases with our consultant."
          style={{ ...input, minHeight: 100, resize: 'vertical' }} />
        <span style={{ fontSize: 12, color: '#64748B' }}>No phone numbers here. Dentists reply by private message.</span>
      </div>

      <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={lbl}>How Dentists Reply</div>
        <div style={{ fontSize: 14 }}><b>Private message on DentistIn</b><br /><span style={{ color: '#64748B' }}>Always on. You see their profile first.</span></div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, cursor: 'pointer' }}>
          <input type="checkbox" checked={v.whatsappAlerts} onChange={e => set('whatsappAlerts', e.target.checked)} style={{ width: 20, height: 20, marginTop: 1, flex: 'none' }} />
          <span><b>WhatsApp me when someone applies</b><br /><span style={{ color: '#64748B' }}>Sent from DentistIn. Your number stays private.</span></span>
        </label>
      </div>

      <div style={{ fontSize: 14, color: '#334155' }}>Clinic: <b>{clinicLine}</b></div>
      {!jobId && !obs && typeof openSeekers === 'number' && openSeekers > 0 && (
        <div style={{ background: '#EFF6FF', color: '#1E3A8A', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}>
          {openSeekers} dentist{openSeekers === 1 ? '' : 's'} with Open to Work in your city will get one alert.
        </div>
      )}
      {error && <div role="alert" style={{ fontSize: 14, color: '#B91C1C', fontWeight: 600 }}>{error}</div>}
      <button type="submit" disabled={busy} style={btn}>{busy ? 'Saving…' : jobId ? 'Save Changes' : obs ? 'Post Observership' : 'Post Job'}</button>
    </form>
  )
}
