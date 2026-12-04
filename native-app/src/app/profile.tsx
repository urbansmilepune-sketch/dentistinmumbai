// Your clinic profile: what patients see on your public page. Name, clinic,
// degree, experience, about you, phone and WhatsApp, address, fee, languages,
// specialties and "why choose us". Photos are on their own screen.
import { useCallback, useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api, send } from '../lib/api'
import { pickPhoto, uploadBranding } from '../lib/photo'
import { C, R } from '../lib/theme'

interface Profile {
  name: string; clinicName: string; degree: string; qualifications: string; experienceYears: string; bio: string; phone: string; whatsapp: string
  website: string; address: string; consultationFee: string; mciNumber: string; emi: boolean; languages: string[]; specialties: string[]; whyChooseUs: string[]
  /** Missing from website builds before 4 Dec 2026. */
  gender?: string
}
interface Extra { location?: { mapsSaved: boolean; area: string | null }; branding?: { logo: string | null; signature: string | null; stampAt: string | null } }
interface Data extends Extra { profile: Profile; publicUrl: string | null; options: { languages: string[]; specialties: string[]; degrees: string[]; genders?: string[] } }
const GENDER_LABEL: Record<string, string> = { male: 'Male', female: 'Female', other: 'Other', 'prefer not to say': 'Prefer Not to Say' }
const toggle = (l: string[], v: string) => (l.includes(v) ? l.filter(x => x !== v) : [...l, v])

export default function ProfileScreen() {
  const [data, setData] = useState<Data | null>(null)
  const [p, setP] = useState<Profile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    api<Data>('/api/app/profile').then(r => { setData(r); setP({ ...r.profile, whyChooseUs: r.profile.whyChooseUs.length ? r.profile.whyChooseUs : [''] }) }).catch(e => setError((e as Error).message))
  }, [])

  // Location and branding change on other screens / uploads: refresh just
  // those on focus, so unsaved edits in the form are kept.
  const [extra, setExtra] = useState<Extra>({})
  const [brandBusy, setBrandBusy] = useState<string | null>(null)
  const refreshExtra = useCallback(() => { api<Data>('/api/app/profile').then(r => setExtra({ location: r.location, branding: r.branding })).catch(() => {}) }, [])
  useFocusEffect(refreshExtra)

  function brand(kind: 'logo' | 'signature' | 'stamp', has: boolean) {
    const label = { logo: 'Clinic Logo', signature: 'Digital Signature', stamp: 'Clinic Stamp' }[kind]
    const up = async (from: 'camera' | 'library') => {
      try {
        const uri = await pickPhoto(from, kind === 'logo', kind === 'signature' ? 700 : 900)
        if (!uri) return
        setBrandBusy(kind)
        await uploadBranding(kind, uri); tap(); refreshExtra()
      } catch (e) { Alert.alert('Could not upload', (e as Error).message) }
      finally { setBrandBusy(null) }
    }
    const remove = async () => {
      setBrandBusy(kind)
      try { await api(kind === 'stamp' ? '/api/dentist/upload-stamp' : `/api/app/branding?kind=${kind}`, { method: 'DELETE' }); tap(); refreshExtra() }
      catch (e) { Alert.alert('Could not remove', (e as Error).message) }
      finally { setBrandBusy(null) }
    }
    Alert.alert(label, kind === 'stamp' ? 'Stamp it on plain white paper and take a clear photo from above.' : kind === 'signature' ? 'Sign on plain white paper and take a clear photo.' : 'A square logo works best.', [
      { text: 'Take Photo', onPress: () => up('camera') },
      { text: 'From Gallery', onPress: () => up('library') },
      ...(has ? [{ text: 'Remove', style: 'destructive' as const, onPress: remove }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ])
  }

  const set = (patch: Partial<Profile>) => { setDirty(true); setP(x => (x ? { ...x, ...patch } : x)) }

  async function save() {
    if (!p) return
    setBusy(true)
    try { await send('/api/app/profile', p); tap(); setDirty(false); Alert.alert('Profile saved', 'Patients see the changes on your page now.') }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  const field = (label: string, key: keyof Profile, opts: { placeholder?: string; multiline?: boolean; numeric?: boolean; phone?: boolean; max?: number } = {}) => (
    <View style={{ gap: 4 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput value={String(p![key] ?? '')} onChangeText={v => set({ [key]: opts.numeric ? v.replace(/[^\d]/g, '') : v } as Partial<Profile>)}
        placeholder={opts.placeholder} placeholderTextColor={C.faint} multiline={opts.multiline} maxLength={opts.max ?? 200}
        keyboardType={opts.numeric ? 'number-pad' : opts.phone ? 'phone-pad' : 'default'}
        style={[st.input, opts.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }]} />
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <TopBar title="Clinic Profile" right={data?.publicUrl ? <BarIcon name="open-outline" label="Your Public Page" onPress={() => Linking.openURL(data.publicUrl!)} /> : undefined} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {error ? <Card><Text style={{ color: C.body }}>{error}</Text></Card> : !p || !data ? (
            [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 160, borderRadius: R.card }} />)
          ) : (
            <>
              <Pressable onPress={() => { tap(); router.push('/photos') }} style={st.photos}>
                <Text style={st.photosText}>Photos: your photo, cover and clinic gallery ›</Text>
              </Pressable>
              <Card style={{ gap: 12 }}>
                <Text style={st.h}>About You</Text>
                {field('Your Name', 'name', { placeholder: 'Dr. ...', max: 120 })}
                {field('Clinic Name', 'clinicName', { max: 160 })}
                <Text style={st.label}>Degree</Text>
                <View style={st.wrap}>{data.options.degrees.map(d => <Chip key={d} label={d} on={p.degree === d} onPress={() => set({ degree: p.degree === d ? '' : d })} />)}</View>
                {field('Other Qualifications', 'qualifications', { placeholder: 'e.g. Fellowship in Implantology', max: 300 })}
                {field('Years of Experience', 'experienceYears', { numeric: true, max: 2 })}
                {field('Short Bio', 'bio', { placeholder: 'Your experience and how you treat patients', multiline: true, max: 3000 })}
                {field('Registration Number', 'mciNumber', { max: 60 })}
                {data.options.genders ? (
                  <>
                    <Text style={st.label}>Gender</Text>
                    <View style={st.wrap}>{data.options.genders.map(g => <Chip key={g} label={GENDER_LABEL[g] || g} on={p.gender === g} onPress={() => set({ gender: p.gender === g ? '' : g })} />)}</View>
                  </>
                ) : null}
              </Card>
              {extra.location ? (
                <Card style={{ gap: 10 }}>
                  <Text style={st.h}>Location</Text>
                  <Pressable onPress={() => { tap(); router.push({ pathname: '/setup', params: { step: '3' } }) }} style={st.navRow} accessibilityRole="button">
                    <Ionicons name="location-outline" size={20} color={C.mute} />
                    <View style={{ flex: 1 }}>
                      <Text style={st.navLabel}>Clinic on Google Maps and Area</Text>
                      <Text style={st.navSub}>{extra.location.mapsSaved ? `On the map${extra.location.area ? ` · ${extra.location.area}` : ''}` : 'Not set. Patients can’t get directions yet'}</Text>
                    </View>
                    <Text style={st.link}>{extra.location.mapsSaved ? 'Change' : 'Set'}</Text>
                  </Pressable>
                </Card>
              ) : null}
              {extra.branding ? (
                <Card style={{ gap: 10 }}>
                  <Text style={st.h}>Clinic Branding</Text>
                  <Text style={st.navSub}>Printed on prescriptions, bills and treatment plans.</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {([['logo', 'Logo', extra.branding.logo], ['signature', 'Signature', extra.branding.signature], ['stamp', 'Stamp', extra.branding.stampAt]] as const).map(([k, l, v]) => (
                      <Pressable key={k} onPress={() => { tap(); brand(k, !!v) }} style={st.brandTile} disabled={brandBusy === k} accessibilityRole="button" accessibilityLabel={`${l}${v ? ', added' : ', not added'}`}>
                        {k !== 'stamp' && v ? <Image source={{ uri: v }} style={st.brandImg} contentFit="contain" />
                          : <View style={[st.brandImg, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name={v ? 'checkmark-circle' : 'add-circle-outline'} size={26} color={v ? '#15803D' : C.faint} /></View>}
                        <Text style={st.brandLabel}>{brandBusy === k ? 'Uploading…' : l}</Text>
                        <Text style={st.navSub}>{v ? 'Change' : 'Add'}</Text>
                      </Pressable>
                    ))}
                  </View>
                </Card>
              ) : null}
              <Card style={{ gap: 12 }}>
                <Text style={st.h}>Contact</Text>
                {field('Phone', 'phone', { phone: true, max: 20 })}
                {field('WhatsApp (leave blank if same as phone)', 'whatsapp', { phone: true, max: 20 })}
                {field('Clinic Address', 'address', { multiline: true, max: 500 })}
                {field('Website (Optional)', 'website', { max: 300 })}
              </Card>
              <Card style={{ gap: 12 }}>
                <Text style={st.h}>Fees</Text>
                {field('Consultation Fee ₹', 'consultationFee', { numeric: true, max: 6 })}
                <View style={st.row}>
                  <Text style={[st.label, { flex: 1 }]}>EMI Available</Text>
                  <Switch value={p.emi} onValueChange={v => set({ emi: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                </View>
                <Pressable onPress={() => { tap(); router.push('/treatments') }}><Text style={st.link}>Treatment Fees ›</Text></Pressable>
              </Card>
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Languages</Text>
                <View style={st.wrap}>{data.options.languages.map(l => <Chip key={l} label={l} on={p.languages.includes(l)} onPress={() => set({ languages: toggle(p.languages, l) })} />)}</View>
                <Text style={st.h}>Specialties</Text>
                <View style={st.wrap}>{data.options.specialties.map(s => <Chip key={s} label={s} on={p.specialties.includes(s)} onPress={() => set({ specialties: toggle(p.specialties, s) })} />)}</View>
              </Card>
              <Card style={{ gap: 8 }}>
                <Text style={st.h}>Why Choose Us (Up to 5)</Text>
                {p.whyChooseUs.map((w, i) => (
                  <TextInput key={i} value={w} onChangeText={v => set({ whyChooseUs: p.whyChooseUs.map((x, j) => (j === i ? v : x)) })}
                    placeholder="e.g. Painless root canal in one sitting" placeholderTextColor={C.faint} style={st.input} maxLength={200} />
                ))}
                {p.whyChooseUs.length < 5 ? <Pressable onPress={() => set({ whyChooseUs: [...p.whyChooseUs, ''] })}><Text style={st.link}>+ Add a Point</Text></Pressable> : null}
              </Card>
            </>
          )}
        </ScrollView>
        <View style={st.foot}><Button label={dirty ? 'Save Profile' : 'No changes'} disabled={!dirty} busy={busy} onPress={save} /></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  navLabel: { fontSize: 15, fontWeight: '700', color: C.ink },
  navSub: { fontSize: 12.5, color: C.mute },
  brandTile: { flex: 1, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingVertical: 10 },
  brandImg: { width: 64, height: 48, borderRadius: 6, backgroundColor: C.bg },
  brandLabel: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  h: { fontSize: 15.5, fontWeight: '800', color: C.ink },
  label: { fontSize: 13, fontWeight: '700', color: C.mute },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: R.button, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  link: { fontSize: 14.5, fontWeight: '700', color: C.tealDark },
  photos: { backgroundColor: C.tealSoft, borderRadius: R.card, padding: 14 },
  photosText: { fontSize: 14.5, fontWeight: '700', color: C.tealDark },
  foot: { padding: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
})
