// Register from inside the app (3 Dec 2026). Same profile as the website's
// dentistinindia.in/join: a clinic profile on the dentist's city site, or,
// for a town with no city site, on dentistin.in listed under that town.
// The email is proved with a 6-digit code instead of a password, and the
// app opens signed in.
import { useEffect, useMemo, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Button, Chip } from '../components/ui'
import { publicGet, publicPost } from '../lib/api'
import { setSession, type Session } from '../lib/auth'
import { C, R, TAP } from '../lib/theme'

// Same list as the website's sign-up (src/app/join/JoinForm.tsx).
const SPECIALIZATIONS = [
  'General Dentist', 'Orthodontist', 'Implantologist', 'Endodontist', 'Periodontist',
  'Oral Surgeon', 'Pedodontist', 'Prosthodontist', 'Cosmetic Dentist',
]

type City = { slug: string; name: string; state: string }

export default function Register() {
  const [step, setStep] = useState<'form' | 'code'>('form')
  const [f, setF] = useState({ name: '', email: '', phone: '', clinic: '', exp: '', council: '', spec: '' })
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }))
  const [cities, setCities] = useState<City[]>([])
  const [place, setPlace] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const codeRef = useRef<TextInput>(null)

  useEffect(() => {
    publicGet<{ cities?: City[] }>('/api/app/auth/options').then(r => setCities(r.cities || [])).catch(() => {})
  }, [])
  useEffect(() => { if (step === 'code') setTimeout(() => codeRef.current?.focus(), 250) }, [step])

  // A typed name that matches a city site picks that city; anything else is
  // a town with no city site yet.
  const placeText = place.trim()
  const city = useMemo(() => cities.find(c => c.name.toLowerCase() === placeText.toLowerCase()) || null, [cities, placeText])
  const suggestions = useMemo(() => {
    if (city || placeText.length < 2) return []
    const q = placeText.toLowerCase()
    return cities.filter(c => c.name.toLowerCase().includes(q)).slice(0, 6)
  }, [cities, city, placeText])

  function check(): string | null {
    if (f.name.trim().length < 3) return 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'Enter a valid email address.'
    if (f.phone.replace(/\D/g, '').length < 10) return 'Enter your 10-digit mobile number.'
    if (!f.clinic.trim()) return 'Enter your clinic name.'
    if (placeText.length < 2) return 'Enter your city, town or district.'
    if (!f.spec) return 'Pick your specialization.'
    if (!/^\d{1,2}$/.test(f.exp)) return 'Enter your years of experience.'
    if (!f.council.trim()) return 'Enter your State Dental Council registration number.'
    return null
  }

  async function sendCode() {
    const bad = check()
    if (bad) return setError(bad)
    setError(null)
    setBusy(true)
    try {
      await publicPost('/api/auth/email-otp/send', { email: f.email.trim() })
      setCode('')
      setStep('code')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function create(otp = code) {
    if (!/^\d{6}$/.test(otp)) return
    setBusy(true)
    setError(null)
    try {
      const r = await publicPost<{ session: Session }>('/api/app/register', {
        email: f.email.trim(), otp,
        name: f.name.trim(), phone: f.phone.trim(), clinic_name: f.clinic.trim(),
        specialization: f.spec, experience_years: Number(f.exp), mci_registration: f.council.trim(),
        city: city ? city.slug : 'other', town: city ? '' : placeText,
      })
      await setSession(r.session)
    } catch (e) {
      setError((e as Error).message)
      setCode('')
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => (step === 'code' ? (setStep('form'), setError(null)) : router.back())} hitSlop={10} style={{ alignSelf: 'flex-start', marginBottom: 10 }}>
            <Text style={st.back}>‹ {step === 'code' ? 'Edit Details' : 'Sign In'}</Text>
          </Pressable>

          {step === 'form' ? (
            <>
              <Text style={st.h}>Register Your Clinic</Text>
              <Text style={st.sub}>Free. Your clinic profile goes live today, and you get the full app.</Text>

              <Field label="Full Name" value={f.name} onChange={set('name')} placeholder="Dr. is added automatically" autoComplete="name" />
              <Field label="Email" value={f.email} onChange={set('email')} placeholder="you@clinic.com" keyboard="email-address" autoComplete="email" />
              <Field label="Mobile Number" value={f.phone} onChange={set('phone')} placeholder="98765 43210" keyboard="phone-pad" autoComplete="tel" max={14} />
              <Field label="Clinic Name" value={f.clinic} onChange={set('clinic')} placeholder="The clinic you practise at" />

              <Field label="City, Town or District" value={place} onChange={setPlace} placeholder="e.g. Pune, Baramati, Hajipur" max={80} />
              {suggestions.length > 0 && (
                <View style={st.chips}>
                  {suggestions.map(c => <Chip key={c.slug} label={c.name} onPress={() => setPlace(c.name)} />)}
                </View>
              )}
              {city ? (
                <Text style={st.hint}>Your clinic will be listed on the DentistIn site for {city.name}.</Text>
              ) : placeText.length >= 2 ? (
                <Text style={st.hint}>No city site for {placeText} yet. Your clinic will be listed on dentistin.in under {placeText}, and moves to a city site if one opens.</Text>
              ) : null}

              <Text style={st.label}>Specialization</Text>
              <View style={st.chips}>
                {SPECIALIZATIONS.map(s => <Chip key={s} label={s} on={f.spec === s} onPress={() => set('spec')(s)} />)}
              </View>

              <Field label="Years of Experience" value={f.exp} onChange={v => set('exp')(v.replace(/\D/g, '').slice(0, 2))} placeholder="e.g. 8" keyboard="number-pad" />
              <Field label="State Dental Council Registration Number" value={f.council} onChange={set('council')} placeholder="As issued by your State Dental Council" max={60} />

              {error && <Text style={st.err}>{error}</Text>}
              <Button label="Email Me a Code" onPress={sendCode} busy={busy} style={{ marginTop: 18 }} />
              <Text style={st.small}>We send a 6-digit code to your email to confirm it is yours.</Text>
            </>
          ) : (
            <>
              <Text style={st.h}>Enter the 6-Digit Code</Text>
              <Text style={st.sub}>Code sent to {f.email.trim().toLowerCase()}</Text>
              <TextInput
                ref={codeRef} value={code}
                onChangeText={t => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); if (d.length === 6) create(d) }}
                style={[st.input, st.code]} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code"
                maxLength={6} placeholder="••••••" placeholderTextColor={C.faint}
              />
              {error && <Text style={st.err}>{error}</Text>}
              <Button label="Create My Profile" onPress={() => create()} busy={busy} disabled={code.length !== 6} style={{ marginTop: 14 }} />
              <Pressable onPress={sendCode} hitSlop={10} style={{ marginTop: 16, alignSelf: 'center' }}>
                <Text style={{ color: C.mute, fontSize: 14 }}>Didn&apos;t get it? <Text style={{ color: C.tealDark, fontWeight: '700' }}>Send again</Text></Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Field({ label, value, onChange, placeholder, keyboard, autoComplete, max = 120 }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string
  keyboard?: 'email-address' | 'phone-pad' | 'number-pad'; autoComplete?: 'name' | 'email' | 'tel'; max?: number
}) {
  return (
    <>
      <Text style={st.label}>{label}</Text>
      <TextInput
        value={value} onChangeText={onChange} style={st.input} placeholder={placeholder} placeholderTextColor={C.faint}
        keyboardType={keyboard} autoComplete={autoComplete} autoCapitalize={keyboard === 'email-address' ? 'none' : 'words'}
        autoCorrect={false} maxLength={max}
      />
    </>
  )
}

const st = StyleSheet.create({
  page: { padding: 24, paddingBottom: 40 },
  back: { color: C.tealDark, fontWeight: '700', fontSize: 15 },
  h: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sub: { fontSize: 15, color: C.mute, marginTop: 4, marginBottom: 6, lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '700', color: C.mute, marginTop: 16, marginBottom: 6 },
  input: { minHeight: TAP, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, fontSize: 16, color: C.ink },
  code: { fontSize: 26, letterSpacing: 10, fontWeight: '800', textAlign: 'center', marginTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  hint: { fontSize: 13.5, color: C.tealDark, marginTop: 8, lineHeight: 19 },
  err: { color: C.red, fontSize: 14, marginTop: 12 },
  small: { fontSize: 13, color: C.mute, marginTop: 10, textAlign: 'center' },
})
