'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { HONEYPOT_FIELD } from '@/lib/registrationGuards'
import WhatsAppNumberPrompt, { resolveWhatsApp } from '@/components/WhatsAppNumberPrompt'
import { getCityByDomain, isNationalHost, CITY_CONFIGS, DEFAULT_CITY, type CitySlug, type CityConfig } from '@/config/cities'
import { captureRef } from '@/lib/inviteClient'
import { trackCompleteRegistration } from '@/lib/metaPixel'

type AreaStatus = 'idle' | 'loading' | 'ready' | 'error'

type Plan = 'monthly' | 'annual'

const PLAN_COPY: Record<Plan, { label: string; price: string; period: string }> = {
  monthly: { label: 'Monthly', price: '₹999',   period: '/month' },
  annual:  { label: 'Annual',  price: '₹9,999', period: '/year'  },
}

function parsePlan(v: string | null): Plan | null {
  return v === 'monthly' || v === 'annual' ? v : null
}

export default function RegisterPage() {
  const router = useRouter()
  const supabase = createClient()
  const [form, setForm] = useState({
    name: '', phone: '', email: '', clinic_name: '',
    area: '', area_name_raw: '', password: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  // WhatsApp defaults to the phone number; the prompt under the phone field
  // lets the dentist pick a different one.
  const [waSame, setWaSame] = useState(true)
  const [whatsapp, setWhatsapp] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Honeypot: read via ref at submit so a value set directly on the DOM is
  // still captured. Hidden from humans; a filled value flags a bot.
  const honeypotRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  // Success-but-no-session path: profile created against an adopted auth row,
  // sign-in link emailed. Distinct from `error` so it renders green, not red.
  const [notice, setNotice] = useState('')
  const [prefilledFromLogin, setPrefilledFromLogin] = useState(false)
  const [planFromUrl, setPlanFromUrl] = useState<Plan | null>(null)
  // Referral code from ?ref=<code> — captured on mount and passed through to
  // the API so we can attribute the signup to whoever shared the link.
  const [refCode, setRefCode] = useState<string | null>(null)
  const [cityConfig, setCityConfig] = useState<CityConfig>(CITY_CONFIGS[DEFAULT_CITY])
  const city: CitySlug = cityConfig.citySlug

  // Areas dropdown is hydrated from /api/areas?city=<slug> on mount.
  // While the fetch is in flight we show a disabled, loading-labelled select;
  // on failure we degrade to a free-text input so registration never blocks.
  const [areas, setAreas] = useState<{ name: string }[]>([])
  const [areaStatus, setAreaStatus] = useState<AreaStatus>('idle')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const emailParam = params.get('email')
    if (emailParam) {
      setForm(f => ({ ...f, email: emailParam }))
      setPrefilledFromLogin(true)
    }
    const planParam = parsePlan(params.get('plan'))
    if (planParam) setPlanFromUrl(planParam)

    // First touch wins: a code saved in the last 30 days (from any dentist
    // page) beats this visit's ?ref=, so the first channel gets the credit.
    setRefCode(captureRef())

    // City is inferred from the current hostname so a dentist registering on
    // dentistinpune.in lands a row tagged city='pune'.
    //
    // The national parent isn't a city: getCityByDomain falls back to
    // DEFAULT_CITY ('mumbai') for it, which would tag the row 'mumbai' and
    // brand the form for Mumbai. register/layout.tsx already redirects that
    // host to /join server-side; this is the client-side safety net for the
    // case where the layout's header check doesn't apply (e.g. a soft
    // client-side navigation into this route).
    const host = window.location.hostname
    if (isNationalHost(host)) {
      router.replace('/join')
      return
    }
    setCityConfig(getCityByDomain(host))
  }, [router])

  // Refetch areas whenever the resolved city changes. Clear the previously
  // chosen area in case it doesn't exist in the new city's set.
  useEffect(() => {
    let cancelled = false
    setAreaStatus('loading')
    setAreas([])
    setForm(f => ({ ...f, area: '', area_name_raw: '' }))
    fetch(`/api/areas?city=${encodeURIComponent(city)}`)
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (cancelled) return
        const list: { name: string }[] = Array.isArray(data?.areas) ? data.areas : []
        setAreas(list)
        setAreaStatus('ready')
      })
      .catch(err => {
        if (cancelled) return
        console.error('[register] /api/areas fetch failed', err)
        setAreaStatus('error')
      })
    return () => { cancelled = true }
  }, [city])

  function update(key: string, value: string) {
    setForm(f => ({ ...f, [key]: value }))
    setError('')
    setNotice('')
  }

  async function handleSubmit() {
    const required = ['name', 'phone', 'email', 'clinic_name', 'area', 'password']
    const missing = required.filter(k => !form[k as keyof typeof form])
    if (missing.length > 0) { setError('Please fill all required fields.'); return }
    if (!/^\d{10}$/.test(form.phone.replace(/\s/g, ''))) { setError('Please enter a valid 10-digit phone number.'); return }
    if (!waSame && !/^\d{10}$/.test(whatsapp.replace(/\s/g, ''))) {
      setError('Please enter a valid 10-digit WhatsApp number, or tap "Yes, use this number".'); return
    }
    if (form.area === '__other__' && !form.area_name_raw.trim()) {
      setError('Please type your area name.'); return
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.'); return
    }

    const submittingArea = form.area === '__other__' ? '' : form.area
    const submittingAreaRaw = form.area === '__other__' ? form.area_name_raw.trim() : null

    setSubmitting(true)
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          area: submittingArea,
          area_name_raw: submittingAreaRaw,
          whatsapp: resolveWhatsApp(form.phone, waSame, whatsapp),
          city,
          ref: refCode,
          selected_plan: planFromUrl,
          founding_number: Math.floor(Math.random() * 1000) + 1,
          password: form.password,
          [HONEYPOT_FIELD]: honeypotRef.current?.value || '',
        }),
      })
      const data = await res.json()
      if (data.success && data.redirect) {
        trackCompleteRegistration('city_register', city)
        // Restore the session on the client so the browser's
        // credential manager can offer to save the password.
        if (data.session?.access_token) {
          await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          })
        }
        router.refresh()
        router.push(data.redirect)
        return
      }
      // Success with no redirect: the profile was created against a pre-existing
      // auth account, so there's no session to hand back — sign-in happens by
      // clicking the emailed link. Show that instead of the generic error.
      if (data.success && data.notice) {
        trackCompleteRegistration('city_register', city)
        setNotice(data.notice)
        setSubmitting(false)
        return
      }
      setError(data.error || 'Something went wrong. Please try again.')
    } catch {
      setError('Network error. Please try again.')
    }
    setSubmitting(false)
  }

  const inputStyle = {
    width: '100%', padding: '12px 14px', borderRadius: 10,
    border: '1.5px solid var(--border)', fontSize: 14,
    fontFamily: 'var(--font-body)', outline: 'none',
    background: '#fff', boxSizing: 'border-box' as const,
  }
  const labelStyle = { fontSize: 13, fontWeight: 600 as const, display: 'block' as const, marginBottom: 6 }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      {/* Header */}
      <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
        <nav className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <div style={{ width: 34, height: 34, background: 'var(--blue)', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontFamily: 'var(--font-heading)', fontSize: 17 }}>D</div>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, color: 'var(--text)' }}>DentistIn{cityConfig.cityName.replace(/\s+/g, '')}<span style={{ color: 'var(--blue)' }}>{'.' + cityConfig.domain.split('.').slice(1).join('.')}</span></span>
          </Link>
          <Link href="/for-dentists/login" style={{ fontSize: 13, color: 'var(--blue)', fontWeight: 600 }}>Already registered? Login →</Link>
        </nav>
      </header>

      <main style={{ padding: '48px 20px' }}>
        <div style={{ maxWidth: 600, margin: '0 auto' }}>
          {prefilledFromLogin && (
                <div style={{ padding: '14px 18px', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 12, fontSize: 14, color: '#92400E', marginBottom: 24, lineHeight: 1.5 }}>
                  <strong>No account found for {form.email}.</strong> Please complete the registration below to claim your free listing — you&apos;ll be signed in to your dashboard right away.
                </div>
              )}
              {/* The legacy "?plan=monthly|annual" deep-link banner is
                  hidden during the launch phase — see /lib/tier.ts. The
                  planFromUrl state is still parsed (above) so the
                  Razorpay flow can re-enable later without re-plumbing. */}
              {/* Hero */}
              <div style={{ textAlign: 'center', marginBottom: 36 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 16px', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 40, marginBottom: 16 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#F59E0B' }} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#92400E' }}>🏅 Founding Member Programme</span>
                </div>
                <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', marginBottom: 12, lineHeight: 1.2 }}>
                  List Your Clinic Free
                </h1>
                <p style={{ fontSize: 16, color: 'var(--muted)', lineHeight: 1.7, maxWidth: 480, margin: '0 auto' }}>
                  Join {cityConfig.cityName}&apos;s fastest growing dental directory. Free forever for founding members. No credit card. No commission.
                </p>
              </div>

              {/* Trust bar */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'center', marginBottom: 32 }}>
                {['✅ Free forever', '✅ Profile live instantly', '✅ No commission', '✅ No credit card'].map(item => (
                  <span key={item} style={{ fontSize: 13, fontWeight: 600, color: 'var(--blue-dark)' }}>{item}</span>
                ))}
              </div>

              {/* Form */}
              <div style={{ background: '#fff', borderRadius: 20, border: '1px solid var(--border)', padding: '32px' }}>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 20, marginBottom: 24 }}>Registration Form</h2>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {/* Name + Phone */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div>
                      <label style={labelStyle}>Full Name *</label>
                      <input value={form.name} onChange={e => update('name', e.target.value)} placeholder="Dr. Your Name" style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Phone Number *</label>
                      <input value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="10-digit number" type="tel" style={inputStyle} />
                    </div>
                  </div>
                  <WhatsAppNumberPrompt
                    phone={form.phone}
                    same={waSame}
                    whatsapp={whatsapp}
                    onChange={n => { setWaSame(n.same); setWhatsapp(n.whatsapp); setError('') }}
                    inputStyle={inputStyle}
                  />

                  <div>
                    <label style={labelStyle}>Email Address *</label>
                    <input value={form.email} onChange={e => update('email', e.target.value)} placeholder="your@email.com" type="email" autoComplete="email" style={inputStyle} />
                  </div>

                  <div>
                    <label style={labelStyle}>Clinic Name *</label>
                    <input value={form.clinic_name} onChange={e => update('clinic_name', e.target.value)} placeholder="Your Dental Clinic" style={inputStyle} />
                  </div>

                  <div>
                    <label style={labelStyle}>Area in {cityConfig.cityName} *</label>
                    {areaStatus === 'error' ? (
                      <>
                        <input
                          value={form.area}
                          onChange={e => update('area', e.target.value)}
                          placeholder={`Type your area in ${cityConfig.cityName}`}
                          style={inputStyle}
                        />
                        <div style={{ fontSize: 11, color: '#92400E', marginTop: 6 }}>
                          ⚠️ Couldn&apos;t load the area list — please type your area instead.
                        </div>
                      </>
                    ) : areaStatus !== 'ready' ? (
                      <select disabled value="" style={{ ...inputStyle, cursor: 'wait', opacity: 0.7 }}>
                        <option value="">Loading areas in {cityConfig.cityName}…</option>
                      </select>
                    ) : areas.length === 0 ? (
                      <>
                        <input
                          value={form.area}
                          onChange={e => update('area', e.target.value)}
                          placeholder={`Type your area in ${cityConfig.cityName}`}
                          style={inputStyle}
                        />
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                          We don&apos;t have a curated list for {cityConfig.cityName} yet — type your area and we&apos;ll add it.
                        </div>
                      </>
                    ) : (
                      <>
                        <select value={form.area} onChange={e => update('area', e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                          <option value="">Select Your Area</option>
                          {areas.map(a => <option key={a.name} value={a.name}>{a.name}</option>)}
                          <option value="__other__">Other (not in this list)</option>
                        </select>
                        {form.area === '__other__' && (
                          <div style={{ marginTop: 10 }}>
                            <input
                              value={form.area_name_raw}
                              onChange={e => update('area_name_raw', e.target.value)}
                              placeholder={`Type your area in ${cityConfig.cityName}`}
                              style={inputStyle}
                            />
                            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                              We&apos;ll add this area to {cityConfig.cityName} once your listing is live.
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Optional password field */}
                  <div>
                    <label style={labelStyle}>Set Password *</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        value={form.password}
                        onChange={e => update('password', e.target.value)}
                        placeholder="Min 8 characters"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        style={{ ...inputStyle, paddingRight: 44 }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 16 }}
                      >{showPassword ? '🙈' : '👁️'}</button>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
                      You'll use this to login next time.
                    </p>
                  </div>

                  {/* Honeypot — hidden from humans (display:none), NOT type=hidden.
                      Bots fill every field; the server rejects any submission
                      that carries a value here. Do not remove. */}
                  <div style={{ display: 'none' }} aria-hidden="true">
                    <label htmlFor="reg-website">Website</label>
                    <input id="reg-website" name={HONEYPOT_FIELD} ref={honeypotRef} type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
                  </div>

                  {/* Hidden city field — set on mount from window.location.hostname so the
                      backend can tag the row with the correct city. */}
                  <input type="hidden" name="city" value={city} readOnly />

                  {/* Hidden referral field — populated from ?ref=<code> on mount
                      so the referrer is attributed even though it's not a
                      user-editable field. */}
                  {refCode && <input type="hidden" name="ref" value={refCode} readOnly />}

                  {error && (
                    <div style={{ padding: '12px 16px', background: '#FEE2E2', border: '1px solid #FECACA', borderRadius: 10, fontSize: 13, color: '#991B1B' }}>
                      ⚠️ {error}
                    </div>
                  )}

                  {notice && (
                    <div style={{ padding: '12px 16px', background: '#DCFCE7', border: '1px solid #BBF7D0', borderRadius: 10, fontSize: 13, color: '#166534', lineHeight: 1.6 }}>
                      ✓ {notice}
                    </div>
                  )}

                  <button
                    onClick={handleSubmit} disabled={submitting}
                    style={{ width: '100%', padding: '14px', background: '#FF6135', color: '#fff', border: 'none', borderRadius: 12, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 16, cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.7 : 1 }}
                  >{submitting ? 'Submitting...' : '🏅 Claim My Free Listing →'}</button>

                  <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
                    Completely free · No credit card · No hidden charges · Profile live instantly
                  </p>
                </div>
              </div>
        </div>
      </main>
    </div>
  )
}
