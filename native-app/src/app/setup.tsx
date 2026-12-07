// Finish Your Profile (4 Dec 2026, approved mockup MmfwtKgHJet6q1uUrPA39j).
// The same 5 steps and score as the website wizard (src/lib/setupSteps.ts),
// plus the clinic's area. Opens right after registering a clinic in the app,
// and from the % card on the Clinic tab. GET/POST /api/app/setup.
import { useCallback, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { pickPhoto, uploadClinicPhoto } from '../lib/photo'
import { C, R } from '../lib/theme'

type Step = { step: number; key: string; label: string; minutes: string; live: boolean; done: boolean }
interface Setup {
  skip: boolean; pct: number; steps: Step[]
  name: string; clinicName: string; city: string | null; cityName: string
  photo: string | null; mciNumber: string
  location: { saved: boolean; query: string; areas: Array<{ id: string; name: string }>; areaId: string | null; areaName: string }
  fee: string; treatments: Array<{ id: string; name: string; on: boolean }>
  bio: string; bioDraft: string; hoursSaved: boolean
}
type Screen = 'hub' | 1 | 2 | 3 | 4 | 5 | 'done'

/** The map page behind an embed, to check it in Google Maps. */
function mapsLink(embed: string): string | null {
  const src = /src="([^"]+)"/.exec(embed)?.[1]?.replace(/&amp;/g, '&')
  if (!src) return null
  const q = /[?&]q=([^&]+)/.exec(src)?.[1]
  if (q) return `https://www.google.com/maps/search/?api=1&query=${q}`
  return src.replace('&output=embed', '')
}

export default function SetupScreen() {
  const [d, setD] = useState<Setup | null>(null)
  const [error, setError] = useState<string | null>(null)
  // ?step=3 opens one step directly (Edit Clinic Profile › Location).
  const params = useLocalSearchParams<{ step?: string }>()
  const direct = Number(params.step) >= 1 && Number(params.step) <= 5 ? Number(params.step) as Screen : null
  const [screen, setScreen] = useState<Screen>(direct ?? 'hub')
  const [busy, setBusy] = useState(false)
  // Step inputs
  const [reg, setReg] = useState('')
  const [query, setQuery] = useState('')
  const [embed, setEmbed] = useState('')
  const [areaId, setAreaId] = useState<string | null>(null)
  const [subArea, setSubArea] = useState('')
  const [fee, setFee] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [bio, setBio] = useState('')

  const load = useCallback(async () => {
    try {
      const r = await api<Setup>('/api/app/setup')
      setD(r); setError(null)
      setReg(r.mciNumber); setQuery(r.location.query); setAreaId(r.location.areaId)
      setSubArea(r.location.areas.length ? '' : r.location.areaName)
      setFee(r.fee); setPicked(new Set(r.treatments.filter(t => t.on).map(t => t.id)))
      setBio(r.bio || r.bioDraft)
      return r
    } catch (e) { setError((e as Error).message); return null }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const firstOpen = (s: Setup) => (s.steps.find(x => !x.done)?.step ?? null) as Screen | null
  async function next(from: number) {
    const r = await load()
    if (!r) return
    if (direct) return router.canGoBack() ? router.back() : setScreen('hub')
    if (from >= 5) return setScreen('done')
    const later = r.steps.find(x => x.step > from && !x.done)
    setScreen((later?.step ?? 'done') as Screen)
  }
  async function save(body: Record<string, unknown>, from: number) {
    setBusy(true)
    try { await send('/api/app/setup', body); tap(); await next(from) }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  async function addPhoto(from: 'camera' | 'library') {
    try {
      const uri = await pickPhoto(from, true)
      if (!uri) return
      setBusy(true)
      await uploadClinicPhoto(uri, 'profile')
      tap(); await next(1)
    } catch (e) { Alert.alert('Could not add the photo', (e as Error).message) }
    finally { setBusy(false) }
  }

  async function findOnMaps(link = '') {
    if (!link && !query.trim()) return
    setBusy(true)
    try {
      const r = await send<{ maps_embed: string }>('/api/dentist/maps-embed', { input: link, name: link ? '' : query.trim(), clinic_name: d?.clinicName || '' })
      if (!r.maps_embed) throw new Error('Couldn’t find that on Google Maps. Check the name, or paste your Google Maps link.')
      setEmbed(r.maps_embed); tap()
    } catch (e) { Alert.alert('Not found', (e as Error).message) }
    finally { setBusy(false) }
  }

  function pasteLink() {
    if (Platform.OS === 'ios') {
      Alert.prompt('Paste Your Google Maps Link', 'From Google Maps: Share › Copy link', v => { if (v?.trim()) findOnMaps(v.trim()) })
    } else {
      setQuery(''); Alert.alert('Paste Your Link', 'Paste your Google Maps or Google Business link in the box, then tap Find.')
    }
  }

  const title = screen === 'hub' ? 'Finish Your Profile' : screen === 'done' ? 'All Done' : 'Finish Your Profile'
  const step = typeof screen === 'number' ? d?.steps.find(s => s.step === screen) : null

  function Bars() {
    return (
      <View style={st.bars}>
        {d!.steps.map(s => <View key={s.step} style={[st.bar, s.done ? { backgroundColor: C.teal } : s.step === screen ? { backgroundColor: '#9CC8EC' } : null]} />)}
      </View>
    )
  }

  function body() {
    if (!d) return null
    if (screen === 'hub') {
      const live = d.pct >= 80
      return (
        <>
          <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={st.ring}><Text style={st.ringN}>{d.pct}%</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={st.h}>{live ? 'Your Clinic Is Live' : 'Finish Your Profile'}</Text>
              <Text style={st.sub}>{live ? `Patients in ${d.cityName || 'your city'} can find and book you.${d.pct < 100 ? ' Step 5 takes you to 100%.' : ''}` : 'Steps 1 to 4 put your clinic live for patients. About 3 minutes.'}</Text>
            </View>
          </Card>
          <Card style={{ paddingVertical: 2 }}>
            {d.steps.map((s, i) => (
              <Pressable key={s.step} onPress={() => { tap(); setEmbed(''); setScreen(s.step as Screen) }} style={[st.stepRow, i > 0 && st.rowLine]} accessibilityRole="button" accessibilityLabel={`Step ${s.step}, ${s.label}${s.done ? ', done' : ''}`}>
                <View style={[st.dot, s.done && { backgroundColor: '#15803D' }]}>
                  {s.done ? <Ionicons name="checkmark" size={16} color="#fff" /> : <Text style={st.dotN}>{s.step}</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={st.label}>{s.label}</Text>
                  <Text style={st.sub}>{s.done ? 'Done' : s.minutes}{s.live ? '' : ' · optional'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.faint} />
              </Pressable>
            ))}
          </Card>
        </>
      )
    }
    if (screen === 'done') {
      return (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 26 }}>
          <Ionicons name="checkmark-circle" size={56} color="#15803D" />
          <Text style={[st.h, { textAlign: 'center' }]}>Your profile is {d.pct}% done</Text>
          <Text style={[st.sub, { textAlign: 'center' }]}>{d.pct >= 80 ? `Patients in ${d.location.areaName ? d.location.areaName + ', ' : ''}${d.cityName} can now find you, see your fee and book a visit.` : 'Finish the steps left to go live for patients.'}</Text>
          <Text style={[st.sub, { textAlign: 'center', marginTop: 8 }]}>Next, if you like: add your clinic logo, signature and stamp for prescriptions in Me › Edit Clinic Profile.</Text>
        </Card>
      )
    }
    if (screen === 1) {
      return (
        <>
          <Text style={st.sub}>Patients book a face they can see. A clear photo in your clinic coat works best.</Text>
          <View style={{ alignItems: 'center', marginVertical: 8 }}>
            {d.photo ? <Image source={{ uri: d.photo }} style={st.bigAv} contentFit="cover" /> : <View style={[st.bigAv, { backgroundColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="person" size={54} color="#fff" /></View>}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Take Photo" kind="ghost" style={{ flex: 1 }} disabled={busy} onPress={() => addPhoto('camera')} />
            <Button label="From Gallery" kind="ghost" style={{ flex: 1 }} disabled={busy} onPress={() => addPhoto('library')} />
          </View>
        </>
      )
    }
    if (screen === 2) {
      return (
        <Card style={{ gap: 6 }}>
          <Text style={st.fl}>State Dental Council Registration Number</Text>
          <TextInput value={reg} onChangeText={setReg} style={st.input} placeholder="e.g. A-23817" placeholderTextColor={C.faint} maxLength={60} autoCapitalize="characters" />
          <Text style={st.hint}>We check it, then show Registration Checked on your profile.</Text>
        </Card>
      )
    }
    if (screen === 3) {
      const link = embed ? mapsLink(embed) : null
      return (
        <>
          <Card style={{ gap: 6 }}>
            <Text style={st.fl}>Clinic Name and Area</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={query} onChangeText={v => { setQuery(v); setEmbed('') }} style={[st.input, { flex: 1 }]} placeholder="Clinic name, area or a Maps link" placeholderTextColor={C.faint} returnKeyType="search"
                onSubmitEditing={() => findOnMaps(/^https?:\/\//i.test(query.trim()) ? query.trim() : '')} />
              <Button label="Find" kind="ghost" busy={busy && !embed} onPress={() => findOnMaps(/^https?:\/\//i.test(query.trim()) ? query.trim() : '')} />
            </View>
            <Pressable onPress={pasteLink} hitSlop={6}><Text style={st.link}>Paste a Google Maps link instead</Text></Pressable>
          </Card>
          {embed ? (
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Ionicons name="location" size={26} color={C.red} />
                <View style={{ flex: 1 }}>
                  <Text style={st.label}>Found on Google Maps</Text>
                  <Text style={st.sub} numberOfLines={2}>{query.trim() || 'From your link'}</Text>
                </View>
              </View>
              {link ? <Button label="Check on Google Maps" kind="ghost" onPress={() => Linking.openURL(link).catch(() => {})} /> : null}
              <Text style={st.hint}>Patients get directions from this pin. If it’s wrong, paste your Google Maps link.</Text>
            </Card>
          ) : null}
          <Card style={{ gap: 8 }}>
            <Text style={st.fl}>Area</Text>
            {d.location.areas.length ? (
              <View style={st.wrap}>{d.location.areas.map(a => <Chip key={a.id} label={a.name} on={areaId === a.id} onPress={() => { tap(); setAreaId(a.id) }} />)}</View>
            ) : (
              <TextInput value={subArea} onChangeText={setSubArea} style={st.input} placeholder="e.g. Station Road" placeholderTextColor={C.faint} maxLength={80} />
            )}
            <Text style={st.hint}>Patients search by area.</Text>
          </Card>
        </>
      )
    }
    if (screen === 4) {
      return (
        <>
          <Card style={{ gap: 8 }}>
            <Text style={st.fl}>Consultation Fee (₹)</Text>
            <TextInput value={fee} onChangeText={v => setFee(v.replace(/\D/g, '').slice(0, 6))} style={st.input} keyboardType="number-pad" placeholder="e.g. 300" placeholderTextColor={C.faint} />
            <View style={st.wrap}>{['300', '500', '700'].map(v => <Chip key={v} label={`₹${v}`} on={fee === v} onPress={() => { tap(); setFee(v) }} />)}</View>
          </Card>
          <Card style={{ gap: 8 }}>
            <Text style={st.fl}>Treatments You Offer</Text>
            <View style={st.wrap}>{d.treatments.map(t => <Chip key={t.id} label={t.name} on={picked.has(t.id)} onPress={() => { tap(); setPicked(p => { const n = new Set(p); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n }) }} />)}</View>
            <Text style={st.hint}>Add prices and more treatments later in Fees.</Text>
          </Card>
        </>
      )
    }
    if (screen === 5) {
      return (
        <>
          <Card style={{ gap: 6 }}>
            <Text style={st.fl}>About You</Text>
            <TextInput value={bio} onChangeText={setBio} style={[st.input, { minHeight: 130, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={3000} />
            <Text style={st.hint}>{bio.trim().length < 50 ? `A few more words, at least 50 letters (${bio.trim().length} now).` : 'We drafted this from your details. Edit it to sound like you.'}</Text>
          </Card>
          <Card style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[st.fl, { flex: 1 }]}>Clinic Hours</Text>
              <Pressable onPress={() => { tap(); router.push('/hours') }} hitSlop={8}><Text style={st.link}>Change</Text></Pressable>
            </View>
            <Text style={st.sub}>{d.hoursSaved ? 'Your hours are saved.' : 'Mon to Sat, 10 AM to 2 PM and 5 to 9 PM. Sunday closed. Saved with this step; change them anytime.'}</Text>
          </Card>
        </>
      )
    }
    return null
  }

  function cta() {
    if (!d) return null
    if (screen === 'hub') {
      const open = firstOpen(d)
      return <Button label={open ? (d.pct ? 'Continue' : 'Start') : 'Go to My Clinic'} onPress={() => open ? setScreen(open) : router.replace('/clinic')} />
    }
    if (screen === 'done') return <Button label="Go to My Clinic" onPress={() => router.replace('/clinic')} />
    const skip = <Button label="Skip for Now" kind="ghost" onPress={() => setScreen(screen === 5 ? 'hub' : ((screen as number) + 1) as Screen)} />
    if (screen === 1) return d.photo ? <><Button label="Continue" onPress={() => next(1)} />{null}</> : skip
    if (screen === 2) return <><Button label="Save and Continue" busy={busy} disabled={!reg.trim()} onPress={() => save({ step: 'registration', mciNumber: reg }, 2)} />{skip}</>
    if (screen === 3) {
      const areaOk = d.location.areas.length ? !!areaId : true
      return <><Button label="Save and Continue" busy={busy && !!embed} disabled={!embed || !areaOk} onPress={() => save({ step: 'location', mapsEmbed: embed, areaId: areaId || undefined, subArea: subArea || undefined }, 3)} />{skip}</>
    }
    if (screen === 4) return <><Button label="Save and Continue" busy={busy} disabled={fee === ''} onPress={() => save({ step: 'fee', fee: Number(fee), treatmentIds: [...picked] }, 4)} />{skip}</>
    return <><Button label="Save and Finish" busy={busy} disabled={bio.trim().length < 50} onPress={() => save({ step: 'about', bio, useDefaultHours: !d.hoursSaved }, 5)} />{skip}</>
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title={title} onBack={screen === 'hub' || screen === 'done' ? undefined : () => setScreen('hub')}
        right={screen === 'done' ? undefined : <Pressable onPress={() => { tap(); router.canGoBack() ? router.back() : router.replace('/clinic') }} hitSlop={8} style={{ paddingHorizontal: 6 }}><Text style={st.link}>Later</Text></Pressable>} />
      {d && typeof screen === 'number' ? (
        <View style={st.stepHead}>
          <Bars />
          <Text style={st.stepNo}>Step {screen} of 5 · {step?.minutes}</Text>
        </View>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {error && !d ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={load} /></Card>
            : !d ? [0, 1].map(i => <Skeleton key={i} style={{ height: 160, borderRadius: R.card }} />)
            : (<>
              {typeof screen === 'number' ? <Text style={st.title}>{{ 1: 'Add your photo', 2: 'Your registration number', 3: 'Find your clinic on Google Maps', 4: 'Fee and treatments', 5: 'About you and hours' }[screen]}</Text> : null}
              {body()}
            </>)}
        </ScrollView>
        {d ? <View style={st.foot}>{cta()}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  stepHead: { backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 6, borderRadius: 99, backgroundColor: C.line },
  stepNo: { fontSize: 13, fontWeight: '700', color: C.teal, marginTop: 6 },
  title: { fontSize: 21, fontWeight: '800', color: C.ink },
  h: { fontSize: 17, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13.5, color: C.mute, lineHeight: 19 },
  label: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  fl: { fontSize: 14, fontWeight: '700', color: C.ink },
  hint: { fontSize: 12.5, color: C.mute, lineHeight: 17 },
  link: { fontSize: 14, fontWeight: '700', color: C.teal },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ring: { width: 72, height: 72, borderRadius: 36, borderWidth: 7, borderColor: C.teal, alignItems: 'center', justifyContent: 'center' },
  ringN: { fontSize: 18, fontWeight: '800', color: C.ink },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  dot: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' },
  dotN: { fontSize: 13, fontWeight: '800', color: C.teal },
  bigAv: { width: 128, height: 128, borderRadius: 64 },
  foot: { padding: 12, gap: 6, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
