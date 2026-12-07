// Together (7 Dec 2026): every "dentists helping dentists" feature from
// dentistinindia.in in one list.
import { Text } from 'react-native'
import { router } from 'expo-router'
import { Card, Row } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { TILES, type Together } from '../components/TogetherCards'

export default function TogetherScreen() {
  const load = useLoad<Together>('/api/app/together')
  return (
    <Screen title="Together" load={load}>{() => {
      const tiles = TILES(load.data)
      return (
        <>
          <Text style={t.sub}>Dentists helping dentists: learn, celebrate and grow with colleagues across India.</Text>
          <Card style={{ paddingVertical: 2 }}>
            {tiles.map((x, i) => <Row key={x.key} label={`${x.emoji}  ${x.label}`} onPress={() => router.push(x.go as never)} last={i === tiles.length - 1} />)}
          </Card>
        </>
      )
    }}</Screen>
  )
}
