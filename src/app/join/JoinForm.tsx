'use client'

// Client form for /join. POSTs to /api/india/register. On success we
// route the dentist to /for-dentists/login with their email pre-filled
// so they can sign in immediately and start posting cases.
//
// The city dropdown is derived from CITY_CONFIGS in alphabetical order
// (the comment here used to say "13 live city slugs", which went stale as
// soon as cities were added) + a sentinel "other" value so dentists in
// towns with no city site still get a clinic profile: they type their town
// or district and the server lists them on dentistin.in (the catch-all
// site, CITY_CONFIGS.india) with the town as their area.

import { useEffect, useRef, useState } from 'react'
import { CITY_CONFIGS, type CitySlug } from '@/config/cities'
import { HONEYPOT_FIELD } from '@/lib/registrationGuards'
import { captureRef } from '@/lib/inviteClient'
import { trackCompleteRegistration } from '@/lib/metaPixel'
import { MDS_BRANCHES, OPEN_TO_WORK_ROLES, STUDENT_COURSES } from '@/lib/student'

const SPECIALIZATIONS = [
  'General Dentist',
  'Orthodontist',
  'Implantologist',
  'Endodontist',
  'Periodontist',
  'Oral Surgeon',
  'Pedodontist',
  'Prosthodontist',
  'Cosmetic Dentist',
] as const

const CITY_OPTIONS = (Object.entries(CITY_CONFIGS) as Array<[CitySlug, { cityName: string; catchAll?: boolean }]>)
  .filter(([, cfg]) => !cfg.catchAll)
  .map(([slug, cfg]) => ({ slug, label: cfg.cityName }))
  .sort((a, b) => a.label.localeCompare(b.label))

const THIS_YEAR = new Date().getFullYear()
const GRAD_YEARS = Array.from({ length: 8 }, (_, i) => THIS_YEAR - 1 + i)

type AccountType = 'dentist' | 'no_clinic' | 'student'

export default function JoinForm({ initialType = 'dentist' }: { initialType?: AccountType }) {
  // Practising dentist (clinic profile on the city site), registered dentist
  // with no clinic yet, or dental student. The last two have a profile on
  // dentistinindia.in only (3 Dec 2026).
  const [accountType, setAccountType] = useState<AccountType>(initialType)
  const student = accountType === 'student'
  const noClinic = accountType === 'no_clinic'
  const [nc, setNc] = useState({ place: '', open_to_work: true, roles: [] as string[] })
  const [stu, setStu] = useState({ student_course: '', student_branch: '', college: '', study_year: '', graduation_year: '', student_place: '' })
  const setS = (k: keyof typeof stu, v: string) => setStu(p => ({ ...p, [k]: v }))
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    specialization: '',
    city: '',
    town: '',
    clinic_name: '',
    experience_years: '',
    mci_registration: '',
    linkedin_url: '',
  })
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [err, setErr] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  // Honeypot: read via ref at submit time so a value set directly on the DOM
  // (not through a React event) is still captured. Humans never see this field.
  const honeypotRef = useRef<HTMLInputElement>(null)
  // Invite code of the dentist who sent this colleague (/invite/<CODE> or
  // /join?ref=<CODE>) or campaign code (IG-PUNE-W1), remembered on this
  // phone for 30 days, first touch wins. Sent with the signup so the new
  // dentist is credited to whoever brought them.
  useEffect(() => { captureRef() }, [])
  // ?next=/ask (from a shared Ask DentistIn card): after signing in, land
  // there instead of the profile. Same-site paths only. Read when the
  // success box shows (always in the browser, after submit).
  function nextPath(): string {
    if (typeof window === 'undefined') return '/professional/me'
    const n = new URLSearchParams(window.location.search).get('next') || ''
    return n.startsWith('/') && !n.startsWith('//') ? n : '/professional/me'
  }

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm(f => ({ ...f, [k]: v }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (student && !stu.student_course) { setState('error'); setErr('Pick your course.'); return }
    setState('sending'); setErr('')
    try {
      const res = await fetch('/api/india/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(noClinic ? {
          account_type: 'no_clinic',
          name: form.name, email: form.email, phone: form.phone, password: form.password,
          specialization: form.specialization, mci_registration: form.mci_registration,
          experience_years: form.experience_years ? Number(form.experience_years) : 0,
          place: nc.place, open_to_work: nc.open_to_work, open_to_work_roles: nc.roles,
          ref: captureRef() || undefined,
          [HONEYPOT_FIELD]: honeypotRef.current?.value || '',
        } : student ? {
          account_type: 'student',
          name: form.name, email: form.email, phone: form.phone, password: form.password,
          ...stu,
          study_year: stu.study_year ? Number(stu.study_year) : null,
          graduation_year: stu.graduation_year ? Number(stu.graduation_year) : null,
          ref: captureRef() || undefined,
          [HONEYPOT_FIELD]: honeypotRef.current?.value || '',
        } : {
          ...form,
          experience_years: form.experience_years ? Number(form.experience_years) : null,
          ref: captureRef() || undefined,
          [HONEYPOT_FIELD]: honeypotRef.current?.value || '',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        setState('error'); setErr(data?.error || 'Could not register right now')
        return
      }
      trackCompleteRegistration('national_join')
      setSuccessMessage(data.message || 'Profile created.')
      setState('sent')
    } catch {
      setState('error'); setErr('Network error — please try again.')
    }
  }

  if (state === 'sent') {
    return (
      <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: 32, textAlign: 'center' }}>
        <div style={{ fontSize: 44, marginBottom: 8 }}>🎉</div>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 22, color: '#166534', marginBottom: 10 }}>
          You're in.
        </h2>
        <p style={{ fontSize: 14, color: '#166534', lineHeight: 1.7, marginBottom: 20 }}>
          {successMessage}
        </p>
        <a href={`/for-dentists/login?next=${encodeURIComponent(nextPath())}`}
          style={{ display: 'inline-block', padding: '11px 22px', minHeight: 44, background: '#166534', color: '#fff', borderRadius: 8, fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>
          Sign In to Your Profile →
        </a>
      </div>
    )
  }

  const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6 }
  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '11px 14px', minHeight: 44, fontSize: 14,
    borderRadius: 8, border: '1.5px solid #E2E8F0', background: '#fff', color: '#0F1923',
    fontFamily: 'var(--font-body)', outline: 'none', boxSizing: 'border-box',
  }

  return (
    <form onSubmit={submit} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 28, boxShadow: '0 2px 6px rgba(15, 25, 35, 0.04)' }}>
      {/* Honeypot — hidden from humans (display:none), NOT type=hidden. Bots
          that fill every field will fill this; the server rejects any request
          that carries a value here. Do not remove. */}
      <div style={{ display: 'none' }} aria-hidden="true">
        <label htmlFor="j-website">Website</label>
        <input id="j-website" name={HONEYPOT_FIELD} ref={honeypotRef} type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <div style={{ ...labelStyle, marginBottom: 8 }}>I Am a</div>
      <div role="radiogroup" aria-label="I am a" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, background: '#F1F5F9', borderRadius: 12, padding: 4, marginBottom: 18 }}>
        {([['dentist', 'Practising Dentist', 'I have a clinic'], ['no_clinic', 'No Clinic Yet', 'Registered dentist'], ['student', 'Student', 'BDS, intern or MDS']] as const).map(([v, t, sub]) => (
          <button key={v} type="button" role="radio" aria-checked={accountType === v} onClick={() => { setAccountType(v); setErr('') }}
            style={{ minHeight: 56, padding: '6px 4px', border: 'none', borderRadius: 9, cursor: 'pointer', fontFamily: 'var(--font-body)', background: accountType === v ? '#fff' : 'transparent', boxShadow: accountType === v ? '0 1px 3px rgba(15,25,35,0.12)' : 'none', color: '#0F1923' }}>
            <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, lineHeight: 1.25 }}>{t}</span>
            <span style={{ display: 'block', fontSize: 11.5, color: '#64748B', lineHeight: 1.3 }}>{sub}</span>
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 14, marginBottom: 14 }}>
        <div>
          <label style={labelStyle} htmlFor="j-name">Full Name</label>
          <input id="j-name" required value={form.name} onChange={e => set('name', e.target.value)} placeholder={student ? 'Your full name' : '(Dr. is added automatically)'} style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="j-email">Email</label>
          <input id="j-email" type="email" required value={form.email} onChange={e => set('email', e.target.value)} placeholder={student ? 'you@gmail.com' : 'you@clinic.com'} style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="j-phone">Phone</label>
          <input id="j-phone" required value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+91 98xxxxxxxx" style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="j-pass">Password</label>
          <input id="j-pass" type="password" required minLength={8} value={form.password} onChange={e => set('password', e.target.value)} placeholder="8+ characters" style={inputStyle} />
        </div>
        {student ? (<>
          <div style={{ gridColumn: '1 / -1' }}>
            <div style={labelStyle}>Course</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {STUDENT_COURSES.map(c => (
                <button key={c} type="button" aria-pressed={stu.student_course === c} onClick={() => setS('student_course', c)}
                  style={{ minHeight: 40, padding: '0 16px', borderRadius: 999, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, border: stu.student_course === c ? '1px solid #0F172A' : '1px solid #CBD5E1', background: stu.student_course === c ? '#0F172A' : '#fff', color: stu.student_course === c ? '#fff' : '#0F1923' }}>
                  {c}
                </button>
              ))}
            </div>
            {stu.student_course === 'MDS' && (
              <div style={{ fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 1.5 }}>Already running or working at a clinic? Pick Practising Dentist instead, so patients can find you.</div>
            )}
          </div>
          {stu.student_course === 'MDS' && (
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={labelStyle} htmlFor="j-branch">MDS Branch</label>
              <select id="j-branch" required value={stu.student_branch} onChange={e => setS('student_branch', e.target.value)} style={inputStyle}>
                <option value="">Select…</option>
                {MDS_BRANCHES.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
          )}
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle} htmlFor="j-college">College</label>
            <input id="j-college" required minLength={4} maxLength={160} value={stu.college} onChange={e => setS('college', e.target.value)} placeholder="e.g. Govt. Dental College, Nagpur" style={inputStyle} />
          </div>
          {stu.student_course !== 'BDS Intern' && (
            <div>
              <label style={labelStyle} htmlFor="j-year">Year</label>
              <select id="j-year" value={stu.study_year} onChange={e => setS('study_year', e.target.value)} style={inputStyle}>
                <option value="">Select…</option>
                {(stu.student_course === 'MDS' ? [1, 2, 3] : [1, 2, 3, 4]).map(y => <option key={y} value={y}>{['1st', '2nd', '3rd', '4th'][y - 1]} Year</option>)}
              </select>
            </div>
          )}
          <div>
            <label style={labelStyle} htmlFor="j-grad">Expected to Graduate</label>
            <select id="j-grad" required value={stu.graduation_year} onChange={e => setS('graduation_year', e.target.value)} style={inputStyle}>
              <option value="">Select…</option>
              {GRAD_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1', fontSize: 13, color: '#1877F2', background: '#EAF6FF', borderRadius: 8, padding: '10px 12px', lineHeight: 1.5 }}>
            No clinic or registration number needed. Your profile is only on DentistIn India, not on patient sites. When you graduate, switch to practising in one step.
          </div>
        </>) : noClinic ? (<>
          <div>
            <label style={labelStyle} htmlFor="j-spec">Specialization</label>
            <select id="j-spec" required value={form.specialization} onChange={e => set('specialization', e.target.value)} style={inputStyle}>
              <option value="">Select…</option>
              {SPECIALIZATIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle} htmlFor="j-exp">Years of Experience</label>
            <input id="j-exp" type="number" min="0" max="80" value={form.experience_years} onChange={e => set('experience_years', e.target.value.replace(/\D/g, ''))} placeholder="0 if just graduated" style={inputStyle} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle} htmlFor="j-mci">State Dental Council Registration Number</label>
            <input id="j-mci" required value={form.mci_registration} onChange={e => set('mci_registration', e.target.value)} placeholder="As issued by your State Dental Council" style={inputStyle} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle} htmlFor="j-place">City or Town <span style={{ color: '#94A3B8', textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>(where you live)</span></label>
            <input id="j-place" maxLength={80} value={nc.place} onChange={e => setNc(p => ({ ...p, place: e.target.value }))} placeholder="e.g. Pune" style={inputStyle} />
          </div>
          <div style={{ gridColumn: '1 / -1', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10, padding: '12px 14px' }}>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, color: '#0F1923', cursor: 'pointer' }}>
              <input type="checkbox" checked={nc.open_to_work} onChange={e => setNc(p => ({ ...p, open_to_work: e.target.checked }))} style={{ width: 20, height: 20, marginTop: 1 }} />
              <span><strong>Open to Work</strong><br /><span style={{ fontSize: 12.5, color: '#475569' }}>Show clinics you&apos;re looking for a job. You can turn it off any time.</span></span>
            </label>
            {nc.open_to_work && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {OPEN_TO_WORK_ROLES.map(r => {
                  const on = nc.roles.includes(r)
                  return (
                    <button key={r} type="button" aria-pressed={on} onClick={() => setNc(p => ({ ...p, roles: on ? p.roles.filter(x => x !== r) : [...p.roles, r] }))}
                      style={{ minHeight: 40, padding: '0 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 700, border: on ? '1.5px solid #15803D' : '1px solid #CBD5E1', background: on ? '#DCFCE7' : '#fff', color: on ? '#166534' : '#0F1923' }}>
                      {r}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <div style={{ gridColumn: '1 / -1', fontSize: 13, color: '#1877F2', background: '#EAF6FF', borderRadius: 8, padding: '10px 12px', lineHeight: 1.5 }}>
            No clinic needed. Post cases, join discussions and follow colleagues. If your city has a DentistIn site, patients see you there as a Consultant Dentist with no own clinic and can send you an enquiry.
          </div>
        </>) : (<>
        <div>
          <label style={labelStyle} htmlFor="j-spec">Specialization</label>
          <select id="j-spec" required value={form.specialization} onChange={e => set('specialization', e.target.value)} style={inputStyle}>
            <option value="">Select…</option>
            {SPECIALIZATIONS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle} htmlFor="j-city">City</label>
          <select id="j-city" required value={form.city} onChange={e => set('city', e.target.value)} style={inputStyle}>
            <option value="">Select…</option>
            {CITY_OPTIONS.map(c => <option key={c.slug} value={c.slug}>{c.label}</option>)}
            <option value="other">My town isn't listed</option>
          </select>
        </div>
        {form.city === 'other' && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle} htmlFor="j-town">Town or district</label>
            <input id="j-town" required maxLength={80} value={form.town} onChange={e => set('town', e.target.value)} placeholder="e.g. Baramati, Satara, Hajipur" style={inputStyle} />
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 1.5 }}>
              Your clinic profile goes live on dentistin.in, listed under your town. It moves to your city site if one opens.
            </div>
          </div>
        )}
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={labelStyle} htmlFor="j-clinic">Clinic Name</label>
          <input id="j-clinic" required value={form.clinic_name} onChange={e => set('clinic_name', e.target.value)} placeholder="The clinic you practice at" style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="j-exp">Years of Experience</label>
          <input id="j-exp" type="number" min="0" max="80" required value={form.experience_years} onChange={e => set('experience_years', e.target.value.replace(/\D/g, ''))} placeholder="e.g. 8" style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="j-mci">State Dental Council Registration Number</label>
          <input id="j-mci" required value={form.mci_registration} onChange={e => set('mci_registration', e.target.value)} placeholder="As issued by your State Dental Council" style={inputStyle} />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={labelStyle} htmlFor="j-li">LinkedIn URL <span style={{ color: '#94A3B8', textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>(optional)</span></label>
          <input id="j-li" type="url" value={form.linkedin_url} onChange={e => set('linkedin_url', e.target.value)} placeholder="https://linkedin.com/in/…" style={inputStyle} />
        </div>
        </>)}
      </div>

      {state === 'error' && err && (
        <div style={{ fontSize: 13, color: '#DC2626', fontWeight: 600, marginBottom: 12 }}>{err}</div>
      )}

      <button type="submit" disabled={state === 'sending'}
        style={{ width: '100%', padding: '13px 16px', minHeight: 48, background: state === 'sending' ? '#93C5FD' : '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, cursor: state === 'sending' ? 'wait' : 'pointer' }}>
        {state === 'sending' ? 'Creating Profile…' : student ? 'Create Student Profile →' : 'Create My Profile →'}
      </button>
      <p style={{ fontSize: 11, color: '#94A3B8', marginTop: 12, textAlign: 'center', lineHeight: 1.6 }}>
        Already a member? <a href="/for-dentists/login" style={{ color: '#1D4ED8', fontWeight: 600, textDecoration: 'none' }}>Sign In →</a>
      </p>
    </form>
  )
}
