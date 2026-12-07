// Account Settings (7 Dec 2026, same as dentistinindia.in/account): blocked
// dentists (unblock) and Delete My Account.
import { Alert, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Button, Card } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { C } from '../lib/theme'

interface Data { name: string; email: string; blocked: Array<{ id: string; name: string; city: string | null }> }

export default function AccountScreen() {
  const load = useLoad<Data>('/api/app/account')
  const unblock = (id: string) => send('/api/dentist-blocks', { dentistId: id }, 'DELETE').then(load.reload, e => Alert.alert('Could not unblock', (e as Error).message))
  return (
    <Screen title="Account and Privacy" load={load}>{() => {
      const d = load.data!
      return (
        <>
          <Text style={t.sub}>{d.name} · {d.email}</Text>
          <Card style={{ gap: 10 }}>
            <Text style={t.h}>Blocked Dentists</Text>
            <Text style={t.sub}>You don't see their cases, posts or comments. They aren't told.</Text>
            {d.blocked.length === 0 ? <Text style={t.small}>You haven't blocked anyone.</Text> : d.blocked.map(b => (
              <View key={b.id} style={[t.row, { justifyContent: 'space-between' }]}>
                <Text style={[t.name, { flex: 1 }]}>{b.name}{b.city ? <Text style={t.small}> · {b.city}</Text> : null}</Text>
                <Text style={t.link} onPress={() => unblock(b.id)}>Unblock</Text>
              </View>
            ))}
          </Card>
          <Card style={{ gap: 8 }}>
            <Text style={t.h}>Delete My Account</Text>
            <Text style={t.sub}>Removes your network profile content and starts closing your clinic account.</Text>
            <Button label="Delete My Account" kind="ghost" onPress={() => router.push('/delete-account')} style={{ borderColor: '#FECACA' }} />
          </Card>
          <Text style={[t.small, { color: C.faint }]}>Your email can't be changed in the app. Write to app@dentistinindia.in for help.</Text>
        </>
      )
    }}</Screen>
  )
}
