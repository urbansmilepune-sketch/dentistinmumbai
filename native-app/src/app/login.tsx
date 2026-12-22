// Sign in: mobile number (code on WhatsApp, SMS if WhatsApp fails),
// email code, or Google. Same accounts and codes as the website.
import { useEffect, useRef, useState } from 'react'
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin'
import { Button, tap } from '../components/ui'
import { TermsLine } from '../components/TermsLine'
import { publicGet, publicPost } from '../lib/api'
import { setSession, type Session } from '../lib/auth'
import { GOOGLE_SIGNIN_ON, GOOGLE_WEB_CLIENT_ID } from '../lib/config'
import { C, R, TAP } from '../lib/theme'

type Mode = 'phone' | 'email'

if (GOOGLE_SIGNIN_ON) GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID })

export default function Login() {
  const [mode, setMode] = useState<Mode>('phone')
  const [id, setId] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'send' | 'verify' | 'google' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const codeRef = useRef<TextInput>(null)
  // Send Again waits 30 seconds (7 Dec 2026): a few quick taps hit the
  // server's limit and locked the dentist out for 10 minutes.
  const [wait, setWait] = useState(0)
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(w => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  useEffect(() => { if (sentTo) setTimeout(() => codeRef.current?.focus(), 250) }, [sentTo])

  // Mobile-number codes can be switched off on the website (waiting for
  // WhatsApp approval). Then open on Email and hide the mobile tab.
  const [mobileOn, setMobileOn] = useState(true)
  useEffect(() => {
    publicGet<{ mobile: boolean }>('/api/app/auth/options')
      .then(r => { if (!r.mobile) { setMobileOn(false); setMode('email') } })
      .catch(() => {})
  }, [])

  const switchMode = (m: Mode) => { tap(); setMode(m); setId(''); setSentTo(null); setCode(''); setError(null); setNote(null) }

  async function send() {
    setError(null)
    const value = id.trim()
    if (mode === 'phone' && value.replace(/\D/g, '').length < 10) return setError('Enter your 10-digit mobile number.')
    if (mode === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError('Enter a valid email address.')
    setBusy('send')
    try {
      if (mode === 'phone') {
        const r = await publicPost<{ via: 'whatsapp' | 'sms'; phone: string }>('/api/auth/whatsapp-otp/send', { phone: value })
        setNote(r.via === 'sms' ? `Code sent by SMS to ${r.phone}` : `Code sent on WhatsApp to ${r.phone}`)
      } else {
        await publicPost('/api/auth/email-otp/send', { email: value })
        setNote(`Code sent to ${value.toLowerCase()}`)
      }
      setSentTo(value)
      setWait(30)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function verify(otp = code) {
    if (!/^\d{6}$/.test(otp) || !sentTo) return
    setBusy('verify')
    setError(null)
    try {
      const r = mode === 'phone'
        ? await publicPost<{ session: Session }>('/api/app/auth/whatsapp', { phone: sentTo, otp })
        : await publicPost<{ session: Session }>('/api/app/auth/email', { email: sentTo, otp })
      await setSession(r.session)
    } catch (e) {
      setError((e as Error).message)
      setCode('')
      setBusy(null)
    }
  }

  async function google() {
    setError(null)
    setBusy('google')
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
      const res = await GoogleSignin.signIn()
      if (!isSuccessResponse(res)) { setBusy(null); return }
      const idToken = res.data.idToken
      if (!idToken) throw new Error('Google did not return a sign-in token. Please use your mobile number.')
      const r = await publicPost<{ session: Session }>('/api/app/auth/google', { idToken })
      await setSession(r.session)
    } catch (e) {
      if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return
      // Let them pick another Google account next time.
      GoogleSignin.signOut().catch(() => {})
      setError(isErrorWithCode(e) ? 'Google sign-in did not work on this phone. Please use your mobile number.' : (e as Error).message)
      setBusy(null)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.teal }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View style={st.hero}>
            <Image source={require('../../assets/wordmark-white.png')} style={st.logo} resizeMode="contain" accessibilityLabel="dentistIN" />
            {/* First-screen wording picked by Ashish (16 Dec 2026): say who the
                app is for before asking anyone to sign in. */}
            <Text style={st.title} accessibilityRole="header">The Super App for Dentists</Text>
            <Text style={st.tag}>Manage your clinic. Connect with the dental community. Get found by patients.</Text>
          </View>

          <View style={st.sheet}>
            {!sentTo ? (
              <>
                <Text style={st.h}>Sign In</Text>
                <View style={st.seg}>
                  {(mobileOn ? ['phone', 'email'] as Mode[] : ['email'] as Mode[]).map(m => (
                    <Pressable key={m} onPress={() => switchMode(m)} style={[st.segBtn, mode === m && st.segOn]}>
                      <Text style={[st.segText, mode === m && { color: C.ink }]}>{m === 'phone' ? 'Mobile Number' : 'Email'}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={st.inputWrap}>
                  {mode === 'phone' && <Text style={st.prefix}>+91</Text>}
                  <TextInput
                    value={id} onChangeText={setId} style={st.input}
                    placeholder={mode === 'phone' ? '98765 43210' : 'you@clinic.com'} placeholderTextColor={C.faint}
                    keyboardType={mode === 'phone' ? 'phone-pad' : 'email-address'} autoCapitalize="none" autoCorrect={false}
                    autoComplete={mode === 'phone' ? 'tel' : 'email'} returnKeyType="send" onSubmitEditing={send} maxLength={mode === 'phone' ? 14 : 120}
                  />
                </View>
                {error && <Text style={st.err}>{error}</Text>}
                <Button label={mode === 'phone' ? 'Get Code on WhatsApp' : 'Email Me a Code'} onPress={send} busy={busy === 'send'} style={{ marginTop: 14 }} />
                <TermsLine />
                {GOOGLE_SIGNIN_ON ? (
                  <>
                    <View style={st.or}><View style={st.orLine} /><Text style={st.orText}>or</Text><View style={st.orLine} /></View>
                    <Button label="Continue with Google" kind="ghost" onPress={google} busy={busy === 'google'}
                      icon={<Ionicons name="logo-google" size={18} color={C.ink} />} />
                  </>
                ) : null}
              </>
            ) : (
              <>
                <Pressable onPress={() => { setSentTo(null); setCode(''); setError(null) }} hitSlop={10} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
                  <Text style={{ color: C.tealDark, fontWeight: '700', fontSize: 15 }}>‹ Change</Text>
                </Pressable>
                <Text style={st.h}>Enter the 6-Digit Code</Text>
                <Text style={st.note}>{note}</Text>
                <TextInput
                  ref={codeRef} value={code}
                  onChangeText={t => { const d = t.replace(/\D/g, '').slice(0, 6); setCode(d); if (d.length === 6) verify(d) }}
                  style={[st.inputWrap, st.code]} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp"
                  maxLength={6} placeholder="••••••" placeholderTextColor={C.faint}
                />
                {error && <Text style={st.err}>{error}</Text>}
                <Button label="Sign In" onPress={() => verify()} busy={busy === 'verify'} disabled={code.length !== 6} style={{ marginTop: 14 }} />
                <Pressable onPress={send} disabled={wait > 0 || busy === 'send'} hitSlop={10} style={{ marginTop: 16, alignSelf: 'center' }}>
                  <Text style={{ color: C.mute, fontSize: 14 }}>Didn&apos;t get it? {wait > 0
                    ? <Text style={{ color: C.faint, fontWeight: '700' }}>Send Again in {wait}s</Text>
                    : <Text style={{ color: C.tealDark, fontWeight: '700' }}>Send Again</Text>}</Text>
                </Pressable>
              </>
            )}
            <View style={{ flex: 1 }} />
            {!sentTo && (
              <>
                <Text style={st.newTo}>New to dentistIN?</Text>
                <Button label="Create Free Account" kind="ghost" onPress={() => router.push('/register')} style={{ marginTop: 8 }} />
              </>
            )}
            {/* Patients who install the app by mistake get a way out to their
                city's booking site (dentistinindia.in opens the city picker). */}
            <Pressable accessibilityRole="link" onPress={() => { Linking.openURL('https://dentistinindia.in').catch(() => {}) }} style={st.patient}>
              <Text style={st.patientH}>Looking for a dentist?</Text>
              <Text style={st.patientT}>This app is for dentists. <Text style={{ color: C.tealDark, fontWeight: '700' }}>Find a dentist near you ›</Text></Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  hero: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 28 },
  logo: { width: 200, height: 40, marginTop: 8 },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 14, letterSpacing: -0.4 },
  tag: { color: 'rgba(255,255,255,0.95)', fontSize: 16, lineHeight: 23, marginTop: 6 },
  sheet: { flex: 1, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 24, paddingBottom: 32 },
  h: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  note: { fontSize: 14.5, color: C.mute, marginTop: 4 },
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 12, padding: 4, marginTop: 16 },
  segBtn: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', elevation: 1 },
  segText: { fontSize: 14, fontWeight: '700', color: C.mute },
  inputWrap: { flexDirection: 'row', alignItems: 'center', minHeight: TAP + 6, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 14, marginTop: 14 },
  prefix: { fontSize: 17, fontWeight: '700', color: C.ink, marginRight: 8 },
  input: { flex: 1, fontSize: 17, color: C.ink, paddingVertical: 10 },
  code: { fontSize: 26, letterSpacing: 10, fontWeight: '800', textAlign: 'center', color: C.ink },
  err: { color: C.red, fontSize: 14, marginTop: 10 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 18 },
  orLine: { flex: 1, height: 1, backgroundColor: C.line },
  orText: { color: C.mute, fontSize: 13 },
  newTo: { textAlign: 'center', color: C.mute, fontSize: 14, marginTop: 24 },
  patient: { marginTop: 20, backgroundColor: '#FDEBDD', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, minHeight: TAP },
  patientH: { fontSize: 15, fontWeight: '700', color: C.ink },
  patientT: { fontSize: 14, color: '#334155', marginTop: 2, lineHeight: 20 },
})

