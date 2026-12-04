// Tablet check-in in the app (Phase 2 front desk, Dec 2026). Reception
// opens it and hands the phone or tablet to the patient: three tap-first
// steps in English, Hindi or Marathi, then a "hand it back" screen. The back
// button and swipe are switched off so the patient can't wander into the
// clinic's other data; reception leaves with a long press on Exit.
// Same rules and rows as the dashboard's Tablet check-in: the patient's file
// (new, or found by mobile number) and a waiting-list entry the dentist's
// visit screen picks up.
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { tap } from '../components/ui'
import { api, send } from '../lib/api'
import { clearHomeMemory } from '../lib/useHome'
import { C } from '../lib/theme'

type Lang = 'en' | 'hi' | 'mr'
type Opt = { id: string; en: string; hi: string; mr: string }
interface Setup { clinic: string; doctor: string; options: { concerns: Opt[]; areas: Opt[]; since: Opt[]; triggers: Opt[]; allergies: Opt[]; conditions: Opt[] } }
interface Existing { firstName: string; hasAge: boolean; hasGender: boolean; allergies: string; conditions: string; medicines: string }
type Step = 'start' | 'about' | 'problem' | 'health' | 'done'

const T = {
  start_title: { en: 'Welcome', hi: 'स्वागत है', mr: 'स्वागत आहे' },
  start_sub: { en: 'Please fill a few details for the doctor. It takes about 2 minutes.', hi: 'डॉक्टर के लिए कुछ जानकारी भरें। लगभग 2 मिनट लगेंगे।', mr: 'डॉक्टरांसाठी थोडी माहिती भरा. सुमारे 2 मिनिटे लागतील.' },
  begin: { en: 'Start', hi: 'शुरू करें', mr: 'सुरू करा' },
  step: { en: 'Step', hi: 'चरण', mr: 'पायरी' },
  of: { en: 'of', hi: 'में से', mr: 'पैकी' },
  about_you: { en: 'Tell us about you', hi: 'अपने बारे में बताएं', mr: 'तुमच्याबद्दल सांगा' },
  mobile: { en: 'Mobile Number', hi: 'मोबाइल नंबर', mr: 'मोबाईल नंबर' },
  name: { en: 'Full Name', hi: 'पूरा नाम', mr: 'पूर्ण नाव' },
  age: { en: 'Age', hi: 'उम्र', mr: 'वय' },
  gender: { en: 'Gender', hi: 'लिंग', mr: 'लिंग' },
  male: { en: 'Male', hi: 'पुरुष', mr: 'पुरुष' },
  female: { en: 'Female', hi: 'महिला', mr: 'स्त्री' },
  other: { en: 'Other', hi: 'अन्य', mr: 'इतर' },
  next: { en: 'Next', hi: 'आगे', mr: 'पुढे' },
  back: { en: 'Back', hi: 'पीछे', mr: 'मागे' },
  welcome_back: { en: 'Welcome back', hi: 'फिर से स्वागत है', mr: 'पुन्हा स्वागत आहे' },
  we_have: { en: 'We have your details.', hi: 'आपकी जानकारी हमारे पास है।', mr: 'तुमची माहिती आमच्याकडे आहे.' },
  problem: { en: 'What brings you in today?', hi: 'आज आप किस लिए आए हैं?', mr: 'आज कशासाठी आला आहात?' },
  where: { en: 'Where is the problem?', hi: 'तकलीफ़ कहाँ है?', mr: 'त्रास कुठे आहे?' },
  since: { en: 'Since when?', hi: 'कब से?', mr: 'केव्हापासून?' },
  worse: { en: 'It hurts more with', hi: 'इससे ज़्यादा दर्द होता है', mr: 'यामुळे जास्त दुखते' },
  tap_all: { en: '(tap all that apply)', hi: '(जो लागू हो सब चुनें)', mr: '(लागू असलेले सर्व निवडा)' },
  health: { en: 'Anything the doctor must know?', hi: 'डॉक्टर को क्या पता होना चाहिए?', mr: 'डॉक्टरांना काय माहीत असावे?' },
  allergic: { en: 'Allergic to any medicine?', hi: 'किसी दवा से एलर्जी?', mr: 'कोणत्या औषधाची ऍलर्जी?' },
  any_of: { en: 'Any of these?', hi: 'इनमें से कुछ?', mr: 'यापैकी काही?' },
  none: { en: 'None', hi: 'कोई नहीं', mr: 'काहीही नाही' },
  meds_now: { en: 'Taking any medicines now?', hi: 'अभी कोई दवा ले रहे हैं?', mr: 'सध्या कोणते औषध घेता?' },
  optional: { en: '(optional)', hi: '(वैकल्पिक)', mr: '(ऐच्छिक)' },
  on_file: { en: 'On file', hi: 'पहले से दर्ज', mr: 'आधी नोंदवलेले' },
  no_change: { en: 'Nothing has changed', hi: 'कुछ नहीं बदला', mr: 'काहीही बदललेले नाही' },
  consent: { en: 'I agree that the clinic can keep my health details for my treatment and send me updates on WhatsApp.', hi: 'मैं सहमत हूँ कि क्लिनिक मेरे इलाज के लिए मेरी जानकारी रख सकता है और WhatsApp पर अपडेट भेज सकता है।', mr: 'माझ्या उपचारासाठी क्लिनिक माझी माहिती ठेवू शकते आणि WhatsApp वर अपडेट पाठवू शकते, याला माझी संमती आहे.' },
  done: { en: 'Done', hi: 'हो गया', mr: 'झाले' },
  thanks: { en: 'Thank you', hi: 'धन्यवाद', mr: 'धन्यवाद' },
  seat: { en: 'The doctor has your details. Please take a seat, you will be called shortly.', hi: 'डॉक्टर के पास आपकी जानकारी है। कृपया बैठिए, आपको जल्द बुलाया जाएगा।', mr: 'डॉक्टरांकडे तुमची माहिती आहे. कृपया बसा, तुम्हाला लवकरच बोलावले जाईल.' },
  hand_back: { en: 'Please hand the tablet back to reception', hi: 'कृपया टैबलेट रिसेप्शन को वापस दें', mr: 'कृपया टॅबलेट रिसेप्शनला परत द्या' },
  need_phone: { en: 'Please enter a 10-digit mobile number', hi: 'कृपया 10 अंकों का मोबाइल नंबर डालें', mr: 'कृपया 10 अंकी मोबाईल नंबर टाका' },
  need_name: { en: 'Please enter your name', hi: 'कृपया अपना नाम डालें', mr: 'कृपया तुमचे नाव टाका' },
  need_consent: { en: 'Please tick the box to continue', hi: 'आगे बढ़ने के लिए बॉक्स पर टिक करें', mr: 'पुढे जाण्यासाठी बॉक्सवर टिक करा' },
  saving: { en: 'Saving…', hi: 'सेव हो रहा है…', mr: 'सेव्ह होत आहे…' },
} as const

type Key = keyof typeof T

/** Splits saved text back into the chips it came from plus the rest. */
function splitKnown(text: string, ids: string[]): { picked: string[]; rest: string } {
  const picked = ids.filter(id => text.toLowerCase().includes(id.toLowerCase()))
  let rest = text
  for (const id of picked) rest = rest.replace(new RegExp(id.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'ig'), '')
  return { picked, rest: rest.split(/[,;]/).map(s => s.trim()).filter(Boolean).join(', ') }
}

export default function CheckIn() {
  const [setup, setSetup] = useState<Setup | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [lang, setLang] = useState<Lang>('en')
  const t = (k: Key) => T[k][lang]
  const [step, setStep] = useState<Step>('start')
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [existing, setExisting] = useState<Existing | null>(null)
  const [concerns, setConcerns] = useState<string[]>([])
  const [area, setArea] = useState<string | null>(null)
  const [since, setSince] = useState<string | null>(null)
  const [triggers, setTriggers] = useState<string[]>([])
  const [allergies, setAllergies] = useState<string[]>([])
  const [allergyNone, setAllergyNone] = useState(false)
  const [allergyOther, setAllergyOther] = useState('')
  const [conditions, setConditions] = useState<string[]>([])
  const [conditionNone, setConditionNone] = useState(false)
  const [conditionOther, setConditionOther] = useState('')
  const [meds, setMeds] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [looking, setLooking] = useState(false)
  const [doneName, setDoneName] = useState('')

  const load = useCallback(() => {
    setLoadError(null)
    api<Setup>('/api/app/checkin').then(setSetup).catch(e => setLoadError((e as Error).message))
  }, [])
  useEffect(() => { load() }, [load])

  // The hardware back button does nothing while the patient holds the device.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
    return () => sub.remove()
  }, []))

  function reset() {
    setStep('start'); setPhone(''); setName(''); setAge(''); setGender(''); setExisting(null)
    setConcerns([]); setArea(null); setSince(null); setTriggers([])
    setAllergies([]); setAllergyNone(false); setAllergyOther('')
    setConditions([]); setConditionNone(false); setConditionOther('')
    setMeds(''); setConsent(false); setError(null); setDoneName(''); setLang('en')
  }

  const digits = phone.replace(/\D/g, '').slice(-10)

  async function lookup() {
    if (digits.length !== 10 || !setup) return
    setLooking(true)
    try {
      const r = await send<{ existing: Existing | null }>('/api/app/checkin', { action: 'lookup', phone: digits })
      setExisting(r.existing)
      if (r.existing) {
        const a = splitKnown(r.existing.allergies, setup.options.allergies.map(x => x.id))
        setAllergies(a.picked); setAllergyOther(a.rest)
        const c = splitKnown(r.existing.conditions, setup.options.conditions.map(x => x.id))
        setConditions(c.picked); setConditionOther(c.rest)
        setMeds(r.existing.medicines)
      }
    } catch { setExisting(null) }
    finally { setLooking(false) }
  }

  function goProblem() {
    setError(null)
    if (digits.length !== 10) return setError(t('need_phone'))
    if (!existing && !name.trim()) return setError(t('need_name'))
    setStep('problem')
  }

  async function save(keepHealth: boolean) {
    setError(null)
    if (!consent && !existing) return setError(t('need_consent'))
    if (saving) return
    setSaving(true)
    try {
      const r = await send<{ firstName: string }>('/api/app/checkin', {
        action: 'save', phone: digits, name: name.trim(), age, gender, lang, consent,
        concerns, area, since, triggers, keepHealth,
        allergies, allergyNone, allergyOther, conditions, conditionNone, conditionOther, medicines: meds,
      })
      clearHomeMemory()
      setDoneName(r.firstName)
      setStep('done')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const toggle = (list: string[], set: (v: string[]) => void, id: string) => { tap(); set(list.includes(id) ? list.filter(x => x !== id) : [...list, id]) }
  const chip = (on: boolean, label: string, onPress: () => void, dark = false) => (
    <Pressable key={label} onPress={() => { tap(); onPress() }} style={[st.chip, on && (dark ? st.chipDark : st.chipOn)]}>
      <Text style={[st.chipText, on && { color: dark ? '#fff' : C.tealDark }]}>{label}</Text>
    </Pressable>
  )
  const tile = (on: boolean, label: string, onPress: () => void) => (
    <Pressable key={label} onPress={() => { tap(); onPress() }} style={[st.tile, on && st.chipOn]}>
      <Text style={[st.tileText, on && { color: C.tealDark }]}>{label}</Text>
    </Pressable>
  )
  const big = (text: string, onPress: () => void, alt = false, busy = false) => (
    <Pressable onPress={() => { if (!busy) { tap(); onPress() } }} style={[st.big, alt && st.bigAlt, { flex: alt ? 1 : 2 }]}>
      {busy ? <ActivityIndicator color={alt ? C.ink : '#fff'} /> : <Text style={[st.bigText, alt && { color: C.ink }]}>{text}</Text>}
    </Pressable>
  )
  const label = (text: string, extra?: string) => <Text style={st.label}>{text}{extra ? <Text style={st.labelExtra}> {extra}</Text> : null}</Text>
  const progress = (n: number) => (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3].map(i => <View key={i} style={[st.bar, i <= n && { backgroundColor: C.teal }]} />)}</View>
      <Text style={st.stepText}>{t('step')} {n} {t('of')} 3</Text>
    </View>
  )
  const err = error ? <Text style={st.err}>{error}</Text> : null
  const o = setup?.options

  let body: React.ReactNode
  if (!setup) {
    body = loadError ? (
      <View style={{ gap: 14, paddingTop: 40 }}>
        <Text style={st.sub}>{loadError}</Text>
        {big('Try Again', load)}
        <Text style={st.exit} onPress={() => router.back()}>Exit</Text>
      </View>
    ) : <ActivityIndicator style={{ marginTop: 60 }} color={C.tealDark} />
  } else if (step === 'start') {
    body = (
      <View style={{ gap: 22, alignItems: 'stretch', paddingTop: 30 }}>
        <Text style={[st.h, { textAlign: 'center' }]}>{t('start_title')}</Text>
        <Text style={[st.sub, { textAlign: 'center' }]}>{t('start_sub')}</Text>
        <View style={{ flexDirection: 'row' }}>{big(t('begin'), () => setStep('about'))}</View>
        <Pressable onLongPress={() => { tap(); router.back() }} delayLongPress={700} hitSlop={10}>
          <Text style={st.exit}>Clinic: Press and Hold to Exit Check-In</Text>
        </Pressable>
      </View>
    )
  } else if (step === 'about') {
    body = (
      <View style={{ gap: 20 }}>
        {progress(1)}
        <Text style={st.h}>{t('about_you')}</Text>
        <View style={{ gap: 8 }}>
          {label(t('mobile'))}
          <TextInput value={phone} onChangeText={v => { setPhone(v); setExisting(null) }} onBlur={lookup} onSubmitEditing={lookup}
            keyboardType="phone-pad" placeholder="98XXXXXXXX" placeholderTextColor={C.faint} style={st.input} maxLength={14} autoComplete="off" />
          {looking ? <Text style={st.labelExtra}>…</Text> : existing ? <Text style={st.welcome}>{t('welcome_back')}, {existing.firstName}! {t('we_have')}</Text> : null}
        </View>
        {!existing ? (
          <View style={{ gap: 8 }}>
            {label(t('name'))}
            <TextInput value={name} onChangeText={setName} style={st.input} autoCapitalize="words" maxLength={120} autoComplete="off" />
          </View>
        ) : null}
        {!existing || !existing.hasAge || !existing.hasGender ? (
          <View style={{ flexDirection: 'row', gap: 14 }}>
            {!existing || !existing.hasAge ? (
              <View style={{ width: 100, gap: 8 }}>
                {label(t('age'))}
                <TextInput value={age} onChangeText={v => setAge(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={st.input} />
              </View>
            ) : null}
            {!existing || !existing.hasGender ? (
              <View style={{ flex: 1, gap: 8 }}>
                {label(t('gender'))}
                <View style={st.wrap}>
                  {chip(gender === 'Male', t('male'), () => setGender('Male'))}
                  {chip(gender === 'Female', t('female'), () => setGender('Female'))}
                  {chip(gender === 'Other', t('other'), () => setGender('Other'))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
        {err}
        <View style={{ flexDirection: 'row' }}>{big(t('next'), goProblem)}</View>
      </View>
    )
  } else if (step === 'problem' && o) {
    const showWhere = concerns.some(c => ['pain', 'broken', 'gums', 'missing'].includes(c))
    body = (
      <View style={{ gap: 20 }}>
        {progress(2)}
        <Text style={st.h}>{t('problem')}</Text>
        <View style={st.grid}>{o.concerns.map(c => tile(concerns.includes(c.id), c[lang], () => setConcerns(l => l.includes(c.id) ? l.filter(x => x !== c.id) : [...l, c.id])))}</View>
        {showWhere ? (
          <>
            <View style={{ gap: 8 }}>{label(t('where'))}<View style={st.grid}>{o.areas.map(a => tile(area === a.id, a[lang], () => setArea(area === a.id ? null : a.id)))}</View></View>
            <View style={{ gap: 8 }}>{label(t('since'))}<View style={st.wrap}>{o.since.map(s => chip(since === s.id, s[lang], () => setSince(since === s.id ? null : s.id)))}</View></View>
          </>
        ) : null}
        {concerns.includes('pain') ? (
          <View style={{ gap: 8 }}>{label(t('worse'), t('tap_all'))}<View style={st.wrap}>{o.triggers.map(x => chip(triggers.includes(x.id), x[lang], () => toggle(triggers, setTriggers, x.id)))}</View></View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {big(t('back'), () => setStep('about'), true)}
          {big(t('next'), () => { setError(null); setStep('health') })}
        </View>
      </View>
    )
  } else if (step === 'health' && o) {
    const onFile = existing && (existing.allergies || existing.conditions || existing.medicines)
    body = (
      <View style={{ gap: 20 }}>
        {progress(3)}
        <Text style={st.h}>{t('health')}</Text>
        {onFile ? (
          <View style={st.onFile}>
            <Text style={st.onFileLabel}>{t('on_file')}</Text>
            <Text style={st.sub}>{[existing!.allergies, existing!.conditions, existing!.medicines].filter(Boolean).join(' · ')}</Text>
            <View style={{ flexDirection: 'row' }}>{big(saving ? t('saving') : t('no_change'), () => save(true), false, saving)}</View>
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          {label(t('allergic'))}
          <View style={st.wrap}>
            {chip(allergyNone, t('none'), () => { setAllergyNone(!allergyNone); setAllergies([]); setAllergyOther('') }, true)}
            {o.allergies.map(a => chip(allergies.includes(a.id), a[lang], () => { setAllergyNone(false); setAllergies(l => l.includes(a.id) ? l.filter(x => x !== a.id) : [...l, a.id]) }))}
          </View>
          {!allergyNone ? <TextInput value={allergyOther} onChangeText={setAllergyOther} placeholder={t('other')} placeholderTextColor={C.faint} style={[st.input, st.inputSmall]} /> : null}
        </View>
        <View style={{ gap: 8 }}>
          {label(t('any_of'))}
          <View style={st.wrap}>
            {chip(conditionNone, t('none'), () => { setConditionNone(!conditionNone); setConditions([]); setConditionOther('') }, true)}
            {o.conditions.map(c => chip(conditions.includes(c.id), c[lang], () => { setConditionNone(false); setConditions(l => l.includes(c.id) ? l.filter(x => x !== c.id) : [...l, c.id]) }))}
          </View>
          {!conditionNone ? <TextInput value={conditionOther} onChangeText={setConditionOther} placeholder={t('other')} placeholderTextColor={C.faint} style={[st.input, st.inputSmall]} /> : null}
        </View>
        <View style={{ gap: 8 }}>{label(t('meds_now'), t('optional'))}<TextInput value={meds} onChangeText={setMeds} style={[st.input, st.inputSmall]} /></View>
        {!existing ? (
          <Pressable onPress={() => { tap(); setConsent(!consent) }} style={st.consent}>
            <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={28} color={consent ? C.teal : C.mute} />
            <Text style={[st.sub, { flex: 1, fontSize: 16 }]}>{t('consent')}</Text>
          </Pressable>
        ) : null}
        {err}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {big(t('back'), () => setStep('problem'), true)}
          {big(saving ? t('saving') : t('done'), () => save(false), false, saving)}
        </View>
      </View>
    )
  } else {
    body = (
      <View style={{ gap: 20, alignItems: 'center', paddingTop: 40 }}>
        <View style={st.tick}><Ionicons name="checkmark" size={54} color={C.tealDark} /></View>
        <Text style={[st.h, { textAlign: 'center' }]}>{t('thanks')}{doneName ? `, ${doneName}` : ''}</Text>
        <Text style={[st.sub, { textAlign: 'center' }]}>{t('seat')}</Text>
        <View style={st.handBack}><Text style={st.handBackText}>{t('hand_back')}</Text></View>
        <Pressable onPress={() => { tap(); reset() }} style={st.next}><Text style={st.nextText}>Reception: Start Next Patient</Text></Pressable>
        <Pressable onLongPress={() => { tap(); router.back() }} delayLongPress={700} hitSlop={10}>
          <Text style={st.exit}>Press and Hold to Exit Check-In</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F8FAFC' }} edges={['top', 'bottom']}>
      <View style={st.header}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.clinic} numberOfLines={1}>{setup?.clinic || ' '}</Text>
          {setup?.doctor && setup.doctor !== setup.clinic ? <Text style={st.doctor} numberOfLines={1}>{setup.doctor}</Text> : null}
        </View>
        {step !== 'done' ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([['en', 'English'], ['hi', 'हिंदी'], ['mr', 'मराठी']] as Array<[Lang, string]>).map(([k, l]) => (
              <Pressable key={k} onPress={() => { tap(); setLang(k) }} style={[st.lang, lang === k && st.langOn]}>
                <Text style={[st.langText, lang === k && { color: '#fff' }]}>{l}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          {body}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  clinic: { fontSize: 16, fontWeight: '800', color: C.ink },
  doctor: { fontSize: 13, color: C.mute },
  lang: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  langOn: { backgroundColor: C.navy, borderColor: C.navy },
  langText: { fontSize: 14, fontWeight: '600', color: C.mute },
  h: { fontSize: 27, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sub: { fontSize: 17, color: C.mute, lineHeight: 24 },
  label: { fontSize: 18, fontWeight: '700', color: C.ink },
  labelExtra: { fontSize: 14, fontWeight: '500', color: C.mute },
  input: { minHeight: 58, borderWidth: 2, borderColor: C.line, borderRadius: 14, paddingHorizontal: 16, fontSize: 20, fontWeight: '600', color: C.ink, backgroundColor: '#fff' },
  inputSmall: { fontSize: 17, minHeight: 52 },
  welcome: { backgroundColor: '#DCFCE7', color: '#166534', borderRadius: 14, padding: 14, fontWeight: '600', fontSize: 16, overflow: 'hidden' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: 50, paddingHorizontal: 18, borderRadius: 999, borderWidth: 2, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  chipOn: { borderColor: C.teal, backgroundColor: C.tealSoft },
  chipDark: { borderColor: C.navy, backgroundColor: C.navy },
  chipText: { fontSize: 17, fontWeight: '600', color: C.ink },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 70, borderRadius: 16, borderWidth: 2, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  tileText: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'center' },
  big: { minHeight: 60, borderRadius: 16, backgroundColor: C.teal, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  bigAlt: { backgroundColor: '#fff', borderWidth: 2, borderColor: C.line },
  bigText: { fontSize: 19, fontWeight: '800', color: '#fff' },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.line },
  stepText: { fontSize: 13, fontWeight: '700', color: C.mute, textTransform: 'uppercase', letterSpacing: 0.6 },
  onFile: { borderWidth: 2, borderColor: C.teal, borderRadius: 16, padding: 14, gap: 10 },
  onFileLabel: { fontSize: 13, fontWeight: '800', color: C.tealDark, textTransform: 'uppercase', letterSpacing: 0.6 },
  consent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  err: { backgroundColor: C.redSoft, color: '#991B1B', borderRadius: 12, padding: 12, fontWeight: '600', fontSize: 15, overflow: 'hidden' },
  tick: { width: 96, height: 96, borderRadius: 48, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' },
  handBack: { backgroundColor: C.navy, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 22 },
  handBackText: { color: '#fff', fontWeight: '800', fontSize: 18, textAlign: 'center' },
  next: { marginTop: 24, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18 },
  nextText: { fontSize: 15, color: C.body, fontWeight: '600' },
  exit: { fontSize: 13.5, color: C.faint, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: 8 },
})
