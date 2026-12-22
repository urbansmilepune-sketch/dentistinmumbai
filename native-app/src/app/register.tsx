// Register from inside the app (3 Dec 2026). Same profile as the website's
// dentistinindia.in/join: a clinic profile on the dentist's city site, or,
// for a town with no city site, on dentistin.in listed under that town.
// The email is proved with a 6-digit code instead of a password, and the
// app opens signed in.
// Dental students (3 Dec 2026) pick "I'm a Student": course, college and
// graduation year instead of a clinic and council number. Their profile is
// on dentistinindia.in only, and the app hides the Clinic tab for them.
import { useEffect, useMemo, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useLocalSearchParams } from 'expo-router'
import { TermsLine } from '../components/TermsLine'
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

const COURSES = ['BDS', 'BDS Intern', 'MDS'] as const
// Same list as src/lib/student.ts MDS_BRANCHES (full name → chip label).
const MDS_BRANCHES: Array<[string, string]> = [
  ['Conservative Dentistry and Endodontics', 'Endodontics'], ['Orthodontics', 'Ortho'], ['Periodontics', 'Perio'],
  ['Prosthodontics', 'Prostho'], ['Oral and Maxillofacial Surgery', 'Oral Surgery'], ['Pedodontics', 'Pedo'],
  ['Oral Medicine and Radiology', 'Oral Medicine'], ['Oral Pathology', 'Oral Pathology'], ['Public Health Dentistry', 'Public Health'],
]
const THIS_YEAR = new Date().getFullYear()
const GRAD_YEARS = Array.from({ length: 7 }, (_, i) => String(THIS_YEAR + i))

export default function Register() {
  const [step, setStep] = useState<'form' | 'code'>('form')
  // Practising dentist, registered dentist with no clinic yet, or student
  // (3 Dec 2026). The last two are on dentistinindia.in only.
  const [kind, setKind] = useState<'dentist' | 'no_clinic' | 'student'>('dentist')
  const student = kind === 'student'
  const noClinic = kind === 'no_clinic'
  const [openToWork, setOpenToWork] = useState(true)
  const [stu, setStu] = useState({ course: '', branch: '', college: '', year: '', grad: '' })
  const setS = (k: keyof typeof stu) => (v: string) => setStu(p => ({ ...p, [k]: v }))
  const [f, setF] = useState({ name: '', email: '', phone: '', clinic: '', exp: '', council: '', spec: '' })
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }))
  const [cities, setCities] = useState<City[]>([])
  const [place, setPlace] = useState('')
  const [code, setCode] = useState('')
  // Invite code (12 Dec 2026): the website saved ?ref= but the app never did,
  // so app sign-ups weren't credited to the colleague who invited them.
  const params = useLocalSearchParams<{ ref?: string }>()
  const [ref, setRef] = useState(typeof params.ref === 'string' ? params.ref.toUpperCase().slice(0, 64) : '')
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
    if (student) {
      if (!stu.course) return 'Pick your course.'
      if (stu.course === 'MDS' && !stu.branch) return 'Pick your MDS branch.'
      if (stu.college.trim().length < 4) return 'Enter your college name.'
      if (!stu.grad) return 'Pick the year you expect to graduate.'
      return null
    }
    if (noClinic) {
      if (!f.spec) return 'Pick your specialization.'
      if (!f.council.trim()) return 'Enter your State Dental Council registration number.'
      return null
    }
    if (!f.clinic.trim()) return 'Enter your clinic name.'
    if (placeText.length < 2) return 'Enter your city, town or district.'
    if (!f.spec) return 'Pick your specialization.'
    if (!/^\d{1,2}$/.test(f.exp)) return 'Enter your years of experience.'
    if (!f.council.trim()) return 'Enter your State Dental Council registration number.'
    return null
  }

  // Send Again waits 30 seconds, like sign-in (7 Dec 2026).
  const [wait, setWait] = useState(0)
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(w => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function sendCode() {
    const bad = check()
    if (bad) return setError(bad)
    setError(null)
    setBusy(true)
    try {
      await publicPost('/api/auth/email-otp/send', { email: f.email.trim() })
      setCode('')
      setStep('code')
      setWait(30)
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
      const refCode = /^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(ref.trim()) ? ref.trim() : undefined
      const r = await publicPost<{ session: Session }>('/api/app/register', { ref: refCode, ...(noClinic ? {
        email: f.email.trim(), otp, account_type: 'no_clinic',
        name: f.name.trim(), phone: f.phone.trim(),
        specialization: f.spec, experience_years: f.exp ? Number(f.exp) : 0, mci_registration: f.council.trim(),
        place: placeText, open_to_work: openToWork,
      } : student ? {
        email: f.email.trim(), otp, account_type: 'student',
        name: f.name.trim(), phone: f.phone.trim(),
        student_course: stu.course, student_branch: stu.course === 'MDS' ? stu.branch : '',
        college: stu.college.trim(), study_year: stu.year ? Number(stu.year) : null,
        graduation_year: Number(stu.grad),
      } : {
        email: f.email.trim(), otp,
        name: f.name.trim(), phone: f.phone.trim(), clinic_name: f.clinic.trim(),
        specialization: f.spec, experience_years: Number(f.exp), mci_registration: f.council.trim(),
        city: city ? city.slug : 'other', town: city ? '' : placeText,
      }) })
      await setSession(r.session)
      // A new clinic goes straight to Finish Your Profile (4 Dec 2026), like
      // the website's setup wizard. Wait for the signed-in screens to mount.
      if (!student && !noClinic) setTimeout(() => router.push('/setup'), 400)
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
              <Text style={st.h}>{student || noClinic ? 'Create Your Profile' : 'Register Your Clinic'}</Text>
              <Text style={st.sub}>{student
                ? 'Free. Learn from real cases, follow dentists and share your own. Not shown on patient sites.'
                : noClinic
                  ? 'Free. Post cases, join discussions and show clinics you are open to work. Patients in your city see you as a Consultant Dentist with no own clinic.'
                  : 'Free. Your clinic profile goes live today, and you get the full app.'}</Text>

              <View style={st.seg} accessibilityRole="radiogroup">
                {([['dentist', 'Have a Clinic'], ['no_clinic', 'No Clinic Yet'], ['student', 'Student']] as const).map(([v, t]) => (
                  <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: kind === v }}
                    onPress={() => { setKind(v); setError(null) }} style={[st.segBtn, kind === v && st.segOn]}>
                    <Text style={[st.segText, kind === v && { color: C.ink }]}>{t}</Text>
                  </Pressable>
                ))}
              </View>

              <Field label="Full Name" value={f.name} onChange={set('name')} placeholder={student ? 'Your full name' : 'Dr. is added automatically'} autoComplete="name" />
              <Field label="Email" value={f.email} onChange={set('email')} placeholder={student ? 'you@gmail.com' : 'you@clinic.com'} keyboard="email-address" autoComplete="email" />
              <Field label="Mobile Number" value={f.phone} onChange={set('phone')} placeholder="98765 43210" keyboard="phone-pad" autoComplete="tel" max={14} />
              {student ? (
                <>
                  <Text style={st.label}>Course</Text>
                  <View style={st.chips}>
                    {COURSES.map(c => <Chip key={c} label={c} on={stu.course === c} onPress={() => setS('course')(c)} />)}
                  </View>
                  {stu.course === 'MDS' && (
                    <>
                      <Text style={st.hint}>Already running or working at a clinic? Pick Register My Clinic instead, so patients can find you.</Text>
                      <Text style={st.label}>MDS Branch</Text>
                      <View style={st.chips}>
                        {MDS_BRANCHES.map(([full, short]) => <Chip key={full} label={short} on={stu.branch === full} onPress={() => setS('branch')(full)} />)}
                      </View>
                    </>
                  )}
                  <Field label="College" value={stu.college} onChange={setS('college')} placeholder="e.g. Govt. Dental College, Nagpur" max={160} />
                  {stu.course !== 'BDS Intern' && (
                    <>
                      <Text style={st.label}>Year</Text>
                      <View style={st.chips}>
                        {(stu.course === 'MDS' ? ['1', '2', '3'] : ['1', '2', '3', '4']).map(y => (
                          <Chip key={y} label={['1st', '2nd', '3rd', '4th'][Number(y) - 1]} on={stu.year === y} onPress={() => setS('year')(y)} />
                        ))}
                      </View>
                    </>
                  )}
                  <Text style={st.label}>Expected to Graduate</Text>
                  <View style={st.chips}>
                    {GRAD_YEARS.map(y => <Chip key={y} label={y} on={stu.grad === y} onPress={() => setS('grad')(y)} />)}
                  </View>
                  <Text style={st.hint}>No clinic or registration number needed. When you graduate, switch to practising from Me.</Text>
                </>
              ) : noClinic ? (
                <>
                  <Text style={st.label}>Specialization</Text>
                  <View style={st.chips}>
                    {SPECIALIZATIONS.map(s => <Chip key={s} label={s} on={f.spec === s} onPress={() => set('spec')(s)} />)}
                  </View>
                  <Field label="Years of Experience" value={f.exp} onChange={v => set('exp')(v.replace(/\D/g, '').slice(0, 2))} placeholder="0 if just graduated" keyboard="number-pad" />
                  <Field label="State Dental Council Registration Number" value={f.council} onChange={set('council')} placeholder="As issued by your State Dental Council" max={60} />
                  <Field label="City or Town (Where You Live)" value={place} onChange={setPlace} placeholder="e.g. Pune" max={80} />
                  <Text style={st.label}>Open to Work</Text>
                  <View style={st.chips}>
                    <Chip label="Yes, Looking for a Job" on={openToWork} onPress={() => setOpenToWork(true)} />
                    <Chip label="Not Now" on={!openToWork} onPress={() => setOpenToWork(false)} />
                  </View>
                  <Text style={st.hint}>No clinic needed. Add your clinic from Me when you start practising, and patients can book you.</Text>
                </>
              ) : (<>
              <Field label="Clinic Name" value={f.clinic} onChange={set('clinic')} placeholder="The clinic you practise at" />

              <Field label="City, Town or District" value={place} onChange={setPlace} placeholder="e.g. Pune, Baramati, Hajipur" max={80} />
              {suggestions.length > 0 && (
                <View style={st.chips}>
                  {suggestions.map(c => <Chip key={c.slug} label={c.name} onPress={() => setPlace(c.name)} />)}
                </View>
              )}
              {city ? (
                <Text style={st.hint}>Your clinic will be listed on the dentistIN site for {city.name}.</Text>
              ) : placeText.length >= 2 ? (
                <Text style={st.hint}>No city site for {placeText} yet. Your clinic will be listed on dentistin.in under {placeText}, and moves to a city site if one opens.</Text>
              ) : null}

              <Text style={st.label}>Specialization</Text>
              <View style={st.chips}>
                {SPECIALIZATIONS.map(s => <Chip key={s} label={s} on={f.spec === s} onPress={() => set('spec')(s)} />)}
              </View>

              <Field label="Years of Experience" value={f.exp} onChange={v => set('exp')(v.replace(/\D/g, '').slice(0, 2))} placeholder="e.g. 8" keyboard="number-pad" />
              <Field label="State Dental Council Registration Number" value={f.council} onChange={set('council')} placeholder="As issued by your State Dental Council" max={60} />
              </>)}

              <Field label="Invite Code (Optional)" value={ref} onChange={v => setRef(v.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64))} placeholder="From the colleague who invited you" max={64} />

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
              <TermsLine />
              <Pressable onPress={sendCode} disabled={wait > 0 || busy} hitSlop={10} style={{ marginTop: 16, alignSelf: 'center' }}>
                <Text style={{ color: C.mute, fontSize: 14 }}>Didn&apos;t get it? {wait > 0
                  ? <Text style={{ color: C.faint, fontWeight: '700' }}>Send Again in {wait}s</Text>
                  : <Text style={{ color: C.tealDark, fontWeight: '700' }}>Send Again</Text>}</Text>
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
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 12, padding: 4, gap: 4, marginTop: 14 },
  segBtn: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 14, fontWeight: '700', color: C.mute },
})
