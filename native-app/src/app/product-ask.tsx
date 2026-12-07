// Ask Colleagues which product to buy (7 Dec 2026, same as
// dentistinindia.in/products/ask): pick a category, ask in a line. It goes
// to the Home feed as a "Which product?" question, and colleagues answer
// with a product from the list.
import { useState } from 'react'
import { Alert, ScrollView, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Button, Card, Chip } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import type { ProductList } from '../lib/recs'
import { C } from '../lib/theme'

export default function ProductAsk() {
  const { c } = useLocalSearchParams<{ c?: string }>()
  const load = useLoad<ProductList>('/api/app/products')
  const [cat, setCat] = useState<string | null>(typeof c === 'string' && c ? c : null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask() {
    if (!cat) return Alert.alert('Pick a category')
    setBusy(true)
    try {
      await send('/api/network-posts', { kind: 'question', body: text, productCategory: cat })
      Alert.alert('Asked', 'Your question is on the Home feed. You get an alert when colleagues answer.')
      router.back()
    } catch (e) { Alert.alert('Could not post', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Screen title="Ask Colleagues" load={load}>{() => (
      <Card style={{ gap: 12 }}>
        <Text style={t.h}>Which product should you buy?</Text>
        <Text style={t.sub}>Ask dentists across India. They answer with what they use, from the product list.</Text>
        <Text style={t.name}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {(load.data!.categories || []).map(x => <Chip key={x.key} label={x.label} on={cat === x.key} onPress={() => setCat(x.key)} />)}
        </ScrollView>
        <Text style={t.name}>Your Question</Text>
        <TextInput value={text} onChangeText={setText} multiline maxLength={500} placeholderTextColor={C.faint}
          placeholder="For example: Which apex locator do you trust? Budget under ₹25,000."
          style={[t.input, { minHeight: 96, textAlignVertical: 'top' }]} accessibilityLabel="Your Question" />
        <View><Button label="Ask Colleagues" busy={busy} disabled={!cat || text.trim().length < 10} onPress={ask} /></View>
      </Card>
    )}</Screen>
  )
}
