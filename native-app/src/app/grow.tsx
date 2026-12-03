// Grow your practice: your public profile link, the DentistIn badge for your
// website or Instagram, and the Google booking link (with this month's
// visits from Google). Same data as the dashboard's Badge and Google pages.
import { useCallback, useState } from 'react'
import { Alert, Linking, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from 'expo-router'
import { Image } from 'expo-image'
import { Button, Card, Skeleton, tap } from '../components/ui'
import { TopBar } from '../components/TopBar'
import { api, send } from '../lib/api'
import { C, R } from '../lib/theme'

interface Grow {
  profileUrl: string; badgeUrl: string; verified: boolean
  google: { link: string; steps: string; added: boolean; monthVisits: number }
}

export default function GrowScreen() {
  const [g, setG] = useState<Grow | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setG(await api<Grow>('/api/app/grow')); setError(null) }
    catch (e) { setError((e as Error).message) }
    finally { setRefreshing(false) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function markAdded(added: boolean) {
    setBusy(true)
    try { await send('/api/dentist/google-booking', { added }); tap(); await load() }
    catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <TopBar title="Grow your practice" />
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} colors={[C.tealDark]} />}
      >
        {error ? <Card style={{ gap: 10 }}><Text style={{ color: C.body }}>{error}</Text><Button label="Try again" kind="ghost" onPress={load} /></Card>
          : !g ? [0, 1, 2].map(i => <Skeleton key={i} style={{ height: 150, borderRadius: R.card }} />)
          : (
            <>
              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Google booking button</Text>
                <Text style={st.sub}>Add this link as the booking link on your Google listing. Patients who find you on Google book straight into your clinic.</Text>
                <View style={st.stat}>
                  <Text style={st.big}>{g.google.monthVisits}</Text>
                  <Text style={st.sub}>visits from Google this month</Text>
                </View>
                <Text style={st.link} selectable numberOfLines={2}>{g.google.link}</Text>
                <Button label="Share the link and steps" onPress={() => Share.share({ message: g.google.steps }).catch(() => {})} />
                <Button label="Open Google Business Profile" kind="ghost" onPress={() => Linking.openURL('https://business.google.com/')} />
                {g.google.added
                  ? <Button label="Added on Google ✓ (tap to undo)" kind="ghost" busy={busy} onPress={() => markAdded(false)} />
                  : <Button label="I’ve added it on Google" kind="ghost" busy={busy} onPress={() => markAdded(true)} />}
              </Card>

              <Card style={{ gap: 10 }}>
                <Text style={st.h}>DentistIn badge</Text>
                <Text style={st.sub}>{g.verified ? 'Shows patients your clinic is on DentistIn. Put it on your website, Instagram or clinic display.' : 'Your badge is ready. It shows the verified tick once your profile is verified.'}</Text>
                <View style={st.badgeBox}><Image source={{ uri: g.badgeUrl }} style={{ width: '100%', height: 120 }} contentFit="contain" /></View>
                <Button label="Share badge link" kind="ghost" onPress={() => Share.share({ message: `${g.badgeUrl}\n\nLinks to: ${g.profileUrl}` }).catch(() => {})} />
              </Card>

              <Card style={{ gap: 10 }}>
                <Text style={st.h}>Your profile link</Text>
                <Text style={st.link} selectable numberOfLines={2}>{g.profileUrl}</Text>
                <Button label="Share with patients" onPress={() => Share.share({ message: `Book your visit with us: ${g.profileUrl}` }).catch(() => {})} />
                <Button label="Open my profile" kind="ghost" onPress={() => Linking.openURL(g.profileUrl)} />
              </Card>
            </>
          )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  h: { fontSize: 16, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13.5, color: C.mute, lineHeight: 19 },
  stat: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  big: { fontSize: 28, fontWeight: '800', color: C.tealDark },
  link: { fontSize: 13.5, color: C.tealDark, backgroundColor: C.tealSoft, padding: 10, borderRadius: 10, overflow: 'hidden' },
  badgeBox: { backgroundColor: C.bg, borderRadius: 12, padding: 8 },
})
