// Your photo at the top left of Home, Dentists and Clinic. It opens Me, which
// left the bottom bar on 4 Dec 2026.
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Avatar, tap } from './ui'
import { useHome } from '../lib/useHome'
import { C } from '../lib/theme'

export function MeButton({ size = 32 }: { size?: number }) {
  const me = useHome().data?.me
  return (
    <Pressable hitSlop={6} onPress={() => { tap(); router.navigate('/me') }} accessibilityLabel="Me">
      {me ? <Avatar name={me.name} photo={me.photo} size={size} />
        : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.tealDark, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="person" size={size * 0.55} color="#fff" /></View>}
    </Pressable>
  )
}
