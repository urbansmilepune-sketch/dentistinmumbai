'use client'

// Form for /professional/me/switch. Posts to /api/student/switch.
import { useState } from 'react'

const SPECIALIZATIONS = [
  'General Dentist', 'Orthodontist', 'Implantologist', 'Endodontist', 'Periodontist',
  'Oral Surgeon', 'Pedodontist', 'Prosthodontist', 'Cosmetic Dentist',
]

export default function SwitchForm({ councils, cities, slug, mds, placeHint, addClinicOnly = false }: {
  councils: string[]; cities: Array<{ slug: string; name: string }>; slug: string; mds: boolean; placeHint: string
  /** A registered dentist with no clinic adding one: skip the registration step. */
  addClinicOnly?: boolean
}) {
  const [f, setF] = useState({ council_state: '', mci_number: '', clinic_name: '', city: '', town: '', specialization: mds ? '' : 'General Dentist' })
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }))
  // A student can switch without a clinic (3 Dec 2026, Ashish).
  const [hasClinic, setHasClinic] = useState(true)
  const [openToWork, setOpenToWork] = useState(true)
  const withClinic = addClinicOnly || hasClinic
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<{ message: string; domain: string; noClinic: boolean } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      const body = withClinic ? f : { council_state: f.council_state, mci_number: f.mci_number, specialization: f.specialization, open_to_work: openToWork }
      const res = await fetch('/api/student/switch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) { setErr(data.error || 'Could not switch right now.'); setBusy(false); return }
      setDone({ message: data.message, domain: data.domain, noClinic: !!data.noClinic })
    } catch {
      setErr('Network error. Please try again.'); setBusy(false)
    }
  }

  const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 700, color: '#475569', margin: '14px 0 6px' }
  const input: React.CSSProperties = { width: '100%', minHeight: 46, padding: '10px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', background: '#fff', color: '#0F1923', boxSizing: 'border-box', fontFamily: 'var(--font-body)' }
  const step = (n: number, title: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: n > 1 ? 22 : 0 }}>
      <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#1877F2', color: '#fff', fontWeight: 800, fontSize: 13, display: 'grid', placeItems: 'center' }}>{n}</span>
      <span style={{ fontWeight: 800, fontSize: 16, color: '#0F1923' }}>{title}</span>
    </div>
  )

  if (done?.noClinic) {
    return (
      <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 14, padding: 22 }}>
        <div style={{ fontWeight: 800, fontSize: 18, color: '#065F46', marginBottom: 8 }}>You&apos;re a Registered Dentist Now</div>
        <p style={{ fontSize: 15, color: '#065F46', lineHeight: 1.6, margin: '0 0 16px' }}>{done.message}</p>
        <a href={`/professional/${slug}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 46, padding: '0 18px', borderRadius: 10, background: '#047857', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>My Profile</a>
      </div>
    )
  }

  if (done) {
    return (
      <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 14, padding: 22 }}>
        <div style={{ fontWeight: 800, fontSize: 18, color: '#065F46', marginBottom: 8 }}>{addClinicOnly ? 'Your Clinic Is Added' : 'You\'re Practising Now'}</div>
        <p style={{ fontSize: 15, color: '#065F46', lineHeight: 1.6, margin: '0 0 16px' }}>{done.message} Sign in on {done.domain} to finish your clinic setup: photo, fees, hours and map.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a href={`https://${done.domain}/for-dentists/login`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 46, padding: '0 18px', borderRadius: 10, background: '#047857', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Finish Clinic Setup</a>
          <a href={`/professional/${slug}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 46, padding: '0 18px', borderRadius: 10, background: '#fff', color: '#0F1923', fontWeight: 700, textDecoration: 'none', border: '1px solid #CBD5E1' }}>My Profile</a>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 20 }}>
      {!addClinicOnly && (<>
        {step(1, 'Registration')}
        <label style={label} htmlFor="sw-council">State Dental Council</label>
        <select id="sw-council" required value={f.council_state} onChange={e => set('council_state')(e.target.value)} style={input}>
          <option value="">Select…</option>
          {councils.map(c => <option key={c} value={c}>{c} State Dental Council</option>)}
        </select>
        <label style={label} htmlFor="sw-reg">Registration Number</label>
        <input id="sw-reg" required maxLength={40} value={f.mci_number} onChange={e => set('mci_number')(e.target.value)} placeholder="As issued by your State Dental Council" style={input} />
        <label style={label} htmlFor="sw-spec0">Specialization</label>
        <select id="sw-spec0" required value={f.specialization} onChange={e => set('specialization')(e.target.value)} style={input}>
          <option value="">Select…</option>
          {SPECIALIZATIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        {step(2, 'Your Clinic')}
        <div role="radiogroup" aria-label="Do you have a clinic?" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
          {([[true, 'I Have a Clinic'], [false, 'No Clinic Yet']] as const).map(([v, t]) => (
            <button key={t} type="button" role="radio" aria-checked={hasClinic === v} onClick={() => setHasClinic(v)}
              style={{ minHeight: 46, borderRadius: 10, border: `1.5px solid ${hasClinic === v ? '#1877F2' : '#CBD5E1'}`, background: hasClinic === v ? '#EAF6FF' : '#fff', color: '#0F1923', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>{t}</button>
          ))}
        </div>
      </>)}

      {!withClinic && (
        <div style={{ marginTop: 12 }}>
          <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.55, margin: '0 0 10px' }}>
            Your profile stays on dentistinindia.in as a registered dentist. Patients can&apos;t book you until you add a clinic, which you can do any time.
          </p>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15, color: '#0F1923', cursor: 'pointer', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10, padding: '10px 12px' }}>
            <input type="checkbox" checked={openToWork} onChange={e => setOpenToWork(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1 }} />
            <span><strong>Open to Work</strong><br /><span style={{ fontSize: 13, color: '#475569' }}>Show clinics you&apos;re looking for an associate or consultant job.</span></span>
          </label>
        </div>
      )}

      {withClinic && (<>
      {addClinicOnly && step(1, 'Your Clinic')}
      <label style={label} htmlFor="sw-clinic">Clinic Name</label>
      <input id="sw-clinic" required maxLength={200} value={f.clinic_name} onChange={e => set('clinic_name')(e.target.value)} placeholder="The clinic you own or work at" style={input} />
      <label style={label} htmlFor="sw-city">City</label>
      <select id="sw-city" required value={f.city} onChange={e => set('city')(e.target.value)} style={input}>
        <option value="">Select…</option>
        {cities.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        <option value="other">My town isn&apos;t listed</option>
      </select>
      {f.city === 'other' && (<>
        <label style={label} htmlFor="sw-town">Town or District</label>
        <input id="sw-town" required maxLength={80} value={f.town} onChange={e => set('town')(e.target.value)} placeholder={placeHint ? `e.g. ${placeHint}` : 'e.g. Baramati, Satara, Hajipur'} style={input} />
      </>)}
      <div style={{ fontSize: 13, color: '#1877F2', background: '#EAF6FF', borderRadius: 8, padding: '8px 10px', marginTop: 10, lineHeight: 1.5 }}>
        {f.city === 'other'
          ? `Your clinic will be listed on dentistin.in${f.town ? ` under ${f.town}` : ''}, and moves to a city site if one opens.`
          : f.city ? `Your clinic will be listed on the DentistIn site for ${cities.find(c => c.slug === f.city)?.name}.` : 'Patients find your clinic on your city site.'}
      </div>
      {addClinicOnly && (<>
        <label style={label} htmlFor="sw-spec">Specialization</label>
        <select id="sw-spec" value={f.specialization} onChange={e => set('specialization')(e.target.value)} style={input}>
          <option value="">Keep my current one</option>
          {SPECIALIZATIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </>)}

      {step(addClinicOnly ? 2 : 3, 'Finish Setup')}
      <p style={{ fontSize: 14, color: '#475569', margin: '6px 0 0 36px', lineHeight: 1.5 }}>Photo, fees, hours and map: the same 5 steps every dentist does, on your clinic dashboard.</p>
      </>)}

      {err && <div style={{ color: '#DC2626', fontWeight: 600, fontSize: 14, marginTop: 14 }}>{err}</div>}
      <button type="submit" disabled={busy} style={{ width: '100%', minHeight: 50, marginTop: 18, borderRadius: 12, border: 'none', background: busy ? '#B9DDF6' : '#1877F2', color: '#fff', fontWeight: 800, fontSize: 16, cursor: busy ? 'wait' : 'pointer', fontFamily: 'var(--font-body)' }}>
        {busy ? 'Saving…' : addClinicOnly ? 'Add My Clinic' : withClinic ? 'Switch to Practising' : 'Switch to Registered Dentist'}
      </button>
      {!addClinicOnly && <p style={{ fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 10 }}>Our team checks your number on the council register, usually within a day.</p>}
    </form>
  )
}
