// Patient Leaflets (7 Dec 2026, same as Dashboard > Patient Leaflets):
// aftercare sheets in 8 languages, with the clinic's own edits, sent to
// patients on WhatsApp. Editing stays on the website.
import { useState } from 'react'
import { Linking, Share, Text, View } from 'react-native'
import { Button, Card, Chip } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'

interface Data {
  lang: string; langs: Array<{ code: string; label: string; native: string }>
  clinic: { name: string; phone: string | null }
  sheets: Array<{ key: string; emoji: string; title: string; edited: boolean; message: string }>
}

export default function LeafletsScreen() {
  const [lang, setLang] = useState('en')
  const [open, setOpen] = useState<string | null>(null)
  const load = useLoad<Data>(`/api/app/leaflets?lang=${lang}`)
  return (
    <Screen title="Patient Leaflets" load={load}>{() => {
      const d = load.data!
      return (
        <>
          <Text style={t.sub}>Aftercare instructions to send patients on WhatsApp, with your clinic's name and number.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.langs.map(l => <Chip key={l.code} label={l.native || l.label} on={d.lang === l.code} onPress={() => setLang(l.code)} />)}
          </View>
          {d.sheets.map(s => (
            <Card key={s.key} style={{ gap: 8 }}>
              <Text style={t.name} onPress={() => setOpen(open === s.key ? null : s.key)}>{s.emoji}  {s.title}{s.edited ? '  · Edited' : ''}</Text>
              {open === s.key && <Text style={t.body} selectable>{s.message}</Text>}
              <View style={[t.row, { gap: 10 }]}>
                <Button label="WhatsApp" kind="teal" style={{ flex: 1 }} onPress={() => Linking.openURL(`whatsapp://send?text=${encodeURIComponent(s.message)}`).catch(() => Share.share({ message: s.message }))} />
                <Button label="Share" kind="ghost" style={{ flex: 1 }} onPress={() => Share.share({ message: s.message }).catch(() => {})} />
              </View>
            </Card>
          ))}
          <Text style={t.small}>To change a leaflet's wording, open Patient Leaflets in your clinic dashboard on the website.</Text>
        </>
      )
    }}</Screen>
  )
}
