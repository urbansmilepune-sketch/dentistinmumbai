// Your clinic profile: what patients see on your public page. Name, clinic,
// degree, experience, about you, phone and WhatsApp, address, fee, languages,
// specialties and "why choose us". Photos are on their own screen.
import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar, BarIcon } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Profile {
  name: string; clinicName: string; degree: string; qualifications: string; experienceYears: string; bio: string; phone: string; whatsapp: string
  website: string; address: string; consultationFee: string; mciNumber: string; emi: boolean; languages: string[]; specialties: string[]; whyChooseUs: string[]
}
interface Data { profile: Profile; publicUrl: string | null; options: { languages: string[]; specialties: string[]; degrees: string[] } }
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
      <TopBar title="Clinic profile" right={data?.publicUrl ? <BarIcon name="open-outline" label="See your public page" onPress={() => Linking.openURL(data.publicUrl!)} /> : undefined} />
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
                <Text style={st.h}>About you</Text>
                {field('Your name', 'name', { placeholder: 'Dr. ...', max: 120 })}
                {field('Clinic name', 'clinicName', { max: 160 })}
                <Text style={st.label}>Degree</Text>
                <View style={st.wrap}>{data.options.degrees.map(d => <Chip key={d} label={d} on={p.degree === d} onPress={() => set({ degree: p.degree === d ? '' : d })} />)}</View>
                {field('Other qualifications', 'qualifications', { placeholder: 'e.g. Fellowship in Implantology', max: 300 })}
                {field('Years of experience', 'experienceYears', { numeric: true, max: 2 })}
                {field('About you', 'bio', { placeholder: 'Your experience and how you treat patients', multiline: true, max: 3000 })}
                {field('Registration number', 'mciNumber', { max: 60 })}
              </Card>
              <Card style={{ gap: 12 }}>
                <Text style={st.h}>Contact</Text>
                {field('Phone', 'phone', { phone: true, max: 20 })}
                {field('WhatsApp (leave blank if same as phone)', 'whatsapp', { phone: true, max: 20 })}
                {field('Clinic address', 'address', { multiline: true, max: 500 })}
                {field('Website (optional)', 'website', { max: 300 })}
              </Card>
              <Card style={{ gap: 12 }}>
                <Text style={st.h}>Fees</Text>
                {field('Consultation fee ₹', 'consultationFee', { numeric: true, max: 6 })}
                <View style={st.row}>
                  <Text style={[st.label, { flex: 1 }]}>EMI available</Text>
                  <Switch value={p.emi} onValueChange={v => set({ emi: v })} trackColor={{ true: C.teal, false: '#CBD5E1' }} thumbColor="#fff" />
                </View>
                <Pressable onPress={() => { tap(); router.push('/treatments') }}><Text style={st.link}>Treatment fees ›</Text></Pressable>
              </Card>
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Languages</Text>
                <View style={st.wrap}>{data.options.languages.map(l => <Chip key={l} label={l} on={p.languages.includes(l)} onPress={() => set({ languages: toggle(p.languages, l) })} />)}</View>
                <Text style={st.h}>Specialties</Text>
                <View style={st.wrap}>{data.options.specialties.map(s => <Chip key={s} label={s} on={p.specialties.includes(s)} onPress={() => set({ specialties: toggle(p.specialties, s) })} />)}</View>
              </Card>
              <Card style={{ gap: 8 }}>
                <Text style={st.h}>Why choose us (up to 5)</Text>
                {p.whyChooseUs.map((w, i) => (
                  <TextInput key={i} value={w} onChangeText={v => set({ whyChooseUs: p.whyChooseUs.map((x, j) => (j === i ? v : x)) })}
                    placeholder="e.g. Painless root canal in one sitting" placeholderTextColor={C.faint} style={st.input} maxLength={200} />
                ))}
                {p.whyChooseUs.length < 5 ? <Pressable onPress={() => set({ whyChooseUs: [...p.whyChooseUs, ''] })}><Text style={st.link}>+ Add a point</Text></Pressable> : null}
              </Card>
            </>
          )}
        </ScrollView>
        <View style={st.foot}><Button label={dirty ? 'Save profile' : 'No changes'} disabled={!dirty} busy={busy} onPress={save} /></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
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
