// Enter a dentistIN contest (5 Dec 2026, mockup screen 1): the checklist
// (verification badge + 100 followers), then pick one of this month's
// approved cases, or upload a photo for Dental Photo of the Month.
import { useCallback, useState } from 'react'
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { pickPhoto } from '../lib/photo'
import { C } from '../lib/theme'

interface Data {
  enabled: boolean
  types: Array<{ slug: string; name: string; submission: 'case' | 'photo' }>
  type: { slug: string; name: string; submission: 'case' | 'photo'; reward: string | null }
  month: string | null; entriesOpen: boolean
  /** After the 25th (weekly challenge on): the entry counts for this week only. */
  weekOnly?: boolean
  eligibility: { verified: boolean; followers: number; canEnter: boolean; prizeReady?: boolean; gender: string | null; missing: string | null }
  cases: Array<{ id: string; title: string }>
  genders: Array<{ slug: string; label: string }>
}

export default function ContestEnter() {
  const params = useLocalSearchParams<{ type?: string }>()
  const [type, setType] = useState<string | undefined>(params.type || undefined)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [caseId, setCaseId] = useState<string | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [consent, setConsent] = useState(false)
  const [gender, setGender] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (t?: string) => {
    try {
      const d = await api<Data>(`/api/contests/enter${t ? `?type=${encodeURIComponent(t)}` : ''}`)
      setData(d)
      setCaseId(d.cases?.[0]?.id || null)
      setGender(g => g ?? d.eligibility?.gender ?? null)
      setError(null)
    } catch (e) { setError((e as Error).message) }
  }, [])
  useFocusEffect(useCallback(() => { load(type) }, [load, type]))

  const upload = async () => {
    try {
      const uri = await pickPhoto('library')
      if (!uri) return
      setBusy(true)
      const form = new FormData()
      form.append('file', { uri, name: 'contest.jpg', type: 'image/jpeg' } as unknown as Blob)
      const r = await api<{ url: string }>('/api/contests/upload', { method: 'POST', body: form })
      setPhoto(r.url)
    } catch (e) { Alert.alert('Could not add the photo', (e as Error).message) } finally { setBusy(false) }
  }

  const submit = async () => {
    if (!data) return
    setBusy(true)
    try {
      await send('/api/contests/enter', { type: data.type.slug, caseId, photoUrl: photo, caption, consent, gender })
      router.back()
    } catch (e) { Alert.alert('Could not enter', (e as Error).message) } finally { setBusy(false) }
  }

  const el = data?.eligibility
  const ready = data?.type.submission === 'case' ? !!caseId : !!photo && !!caption.trim() && consent

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Enter a Contest" />
      {error && !data ? (
        <View style={{ padding: 14 }}><Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try Again" kind="ghost" onPress={() => load(type)} /></Card></View>
      ) : !data ? (
        <View style={{ padding: 14, gap: 10 }}>{[0, 1, 2].map(i => <Skeleton key={i} style={{ height: 80, borderRadius: 14 }} />)}</View>
      ) : !data.enabled ? (
        <View style={{ padding: 14 }}><Card><Text style={{ color: C.body }}>Contests open soon.</Text></Card></View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {data.types.map(t => <Chip key={t.slug} label={t.name} on={t.slug === data.type.slug} onPress={() => { setType(t.slug); setPhoto(null); setCaption('') }} />)}
          </ScrollView>
          <Text style={st.h1}>{data.type.name}{data.month ? ` · ${data.month}` : ''}</Text>
          <Card style={{ gap: 10 }}>
            <Check ok={!!el?.verified} text={el?.verified ? 'Verification badge' : 'Verification badge: not yet'} />
            <Check ok={(el?.followers ?? 0) >= 100} text={(el?.followers ?? 0) >= 100 ? `${el?.followers} verified followers: prize-ready` : `Race to 100: ${el?.followers ?? 0} of 100 verified followers (to win a prize, not to enter)`} />
          </Card>
          {!el?.verified ? (
            <Button label="Get Verified" onPress={() => router.push({ pathname: '/verify', params: { next: '/contests' } })} />
          ) : !el.canEnter ? (
            <Text style={st.body}>{el.missing}</Text>
          ) : !data.entriesOpen ? (
            <Text style={st.body}>Entries for this month are closed. The next contest opens on the 1st.</Text>
          ) : (
            <>
              {data.weekOnly ? (
                <Card style={{ backgroundColor: '#FDF0E6', borderColor: C.orange }}>
                  <Text style={st.body}>Entries for this month are closed. If you enter now, it counts for this week’s {data.type.name.replace(/of the Month/i, 'of the Week')} only.</Text>
                </Card>
              ) : null}
              {data.type.submission === 'case' ? (
                data.cases.length === 0 ? (
                  <Card><Text style={st.body}>None of your approved cases from this month can enter yet. Post a case; once it’s approved you can enter it here.</Text></Card>
                ) : (
                  <Card style={{ gap: 8 }}>
                    <Text style={st.label}>Your case (approved, posted this month)</Text>
                    {data.cases.map(c => (
                      <Pressable key={c.id} onPress={() => { tap(); setCaseId(c.id) }} style={[st.option, caseId === c.id && st.optionOn]} accessibilityRole="radio" accessibilityState={{ checked: caseId === c.id }}>
                        <Ionicons name={caseId === c.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={caseId === c.id ? C.tealDark : C.faint} />
                        <Text style={[st.body, { flex: 1 }]} numberOfLines={2}>{c.title}</Text>
                      </Pressable>
                    ))}
                  </Card>
                )
              ) : (
                <Card style={{ gap: 10 }}>
                  {photo ? <Image source={{ uri: photo }} style={st.preview} /> : null}
                  <Button label={photo ? 'Change Photo' : 'Choose Photo'} kind="ghost" busy={busy} onPress={upload} />
                  <Text style={st.label}>Title</Text>
                  <TextInput value={caption} onChangeText={setCaption} maxLength={200} placeholder="For example: Golden hour in the operatory" placeholderTextColor={C.faint} style={st.input} />
                  <Pressable onPress={() => { tap(); setConsent(v => !v) }} style={st.consent} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
                    <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={22} color={consent ? C.tealDark : C.faint} />
                    <Text style={[st.body, { flex: 1 }]}>I took this photo, and anyone who can be recognised in it has given consent.</Text>
                  </Pressable>
                </Card>
              )}
              <Card style={{ gap: 8 }}>
                <Text style={st.label}>Gender (optional, for the female and male winner lists)</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {data.genders.map(g => <Chip key={g.slug} label={g.label} on={gender === g.slug} onPress={() => setGender(cur => cur === g.slug ? null : g.slug)} />)}
                </View>
              </Card>
              <Button label="Enter This Month" busy={busy} disabled={!ready} onPress={submit} />
            </>
          )}
          {data.type.reward ? <Text style={st.hint}>Rewards. {data.type.reward}</Text> : null}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

function Check({ ok, text }: { ok: boolean; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={ok ? '#15803D' : C.amber} />
      <Text style={st.body}>{text}</Text>
    </View>
  )
}

const st = StyleSheet.create({
  h1: { fontSize: 20, fontWeight: '800', color: C.ink },
  body: { fontSize: 14.5, color: C.body, lineHeight: 20 },
  hint: { fontSize: 13, color: C.mute, lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: C.line },
  optionOn: { borderColor: C.tealDark, backgroundColor: C.tealSoft },
  preview: { width: '100%', height: 220, borderRadius: 10, backgroundColor: C.line },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12, fontSize: 15, color: C.ink },
  consent: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', minHeight: 44 },
})
