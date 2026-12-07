// Patient Leaflets (7 Dec 2026, same as Dashboard > Patient Leaflets):
// aftercare sheets in 8 languages, with the clinic's own edits, as a
// clinic-branded picture (JPG) or PDF to send patients, or as WhatsApp text.
// The picture is drawn by the website's own code (see SheetMaker).
// Editing the wording stays on the website.
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Image, Linking, Share, Text, View } from 'react-native'
import { Button, Card, Chip } from '../components/ui'
import { Screen, t, useLoad } from '../components/Screen'
import { shareSheet, useSheetMaker, type SheetBrand, type SheetContent } from '../components/SheetMaker'
import { C } from '../lib/theme'

interface Sheet { key: string; emoji: string; title: string; edited: boolean; message: string; content: SheetContent }
interface Data {
  lang: string; script: string; langs: Array<{ code: string; label: string; native: string }>
  clinic: { name: string; phone: string | null }; brand: SheetBrand
  sheets: Sheet[]
}
type Pic = { data: string; width: number; height: number }

export default function LeafletsScreen() {
  const [lang, setLang] = useState('en')
  const [open, setOpen] = useState<string | null>(null)
  const [pics, setPics] = useState<Record<string, Pic | 'error'>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const sheet = useSheetMaker()
  const load = useLoad<Data>(`/api/app/leaflets?lang=${lang}`)
  const d = load.data

  // Draw the preview picture for the open sheet (kept per sheet and language).
  const picKey = open && d ? `${open}:${d.lang}` : null
  useEffect(() => {
    if (!picKey || !d || pics[picKey]) return
    const s = d.sheets.find(x => x.key === open)
    if (!s) return
    let live = true
    sheet.make({ kind: 'jpg', content: s.content, clinic: d.brand, script: d.script })
      .then(r => { if (live) setPics(p => ({ ...p, [picKey]: r })) })
      .catch(() => { if (live) setPics(p => ({ ...p, [picKey]: 'error' })) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picKey, d])

  async function send(s: Sheet, kind: 'jpg' | 'pdf') {
    if (!d) return
    setBusy(`${s.key}:${kind}`)
    try {
      const cached = pics[`${s.key}:${d.lang}`]
      const r = kind === 'jpg' && cached && cached !== 'error' ? cached : await sheet.make({ kind, content: s.content, clinic: d.brand, script: d.script })
      await shareSheet(r, kind, `${s.key}-${d.lang}-aftercare`, s.title)
    } catch (e) { Alert.alert('Could not make the sheet', (e as Error).message) }
    finally { setBusy(null) }
  }

  const text = (s: Sheet) => Linking.openURL(`whatsapp://send?text=${encodeURIComponent(s.message)}`).catch(() => Share.share({ message: s.message }))

  return (
    <View style={{ flex: 1 }}>
    {sheet.host}
    <Screen title="Patient Leaflets" load={load}>{() => {
      const data = load.data!
      return (
        <>
          <Text style={t.sub}>Aftercare sheets with your clinic's name, logo and number. Send the picture or PDF to patients on WhatsApp.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {data.langs.map(l => <Chip key={l.code} label={l.native || l.label} on={data.lang === l.code} onPress={() => setLang(l.code)} />)}
          </View>
          {data.sheets.map(s => {
            const isOpen = open === s.key
            const pic = pics[`${s.key}:${data.lang}`]
            return (
              <Card key={s.key} style={{ gap: 10 }}>
                <Text style={t.name} onPress={() => setOpen(isOpen ? null : s.key)}>{s.emoji}  {s.title}{s.edited ? '  · Edited' : ''}</Text>
                {isOpen && (
                  pic === 'error' ? <Text style={t.small}>Could not draw the picture. You can still send it as text.</Text>
                  : pic ? <Image source={{ uri: `data:image/jpeg;base64,${pic.data}` }} style={{ width: '100%', aspectRatio: pic.width / pic.height, borderRadius: 8, borderWidth: 1, borderColor: C.line }} resizeMode="contain" />
                  : <View style={{ height: 160, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.teal} /></View>
                )}
                {isOpen ? (
                  <>
                    <View style={[t.row, { gap: 10 }]}>
                      <Button label="Share Picture" kind="teal" style={{ flex: 1 }} busy={busy === `${s.key}:jpg`} onPress={() => send(s, 'jpg')} />
                      <Button label="Share PDF" kind="ghost" style={{ flex: 1 }} busy={busy === `${s.key}:pdf`} onPress={() => send(s, 'pdf')} />
                    </View>
                    <Text style={t.link} onPress={() => text(s)}>Send as WhatsApp Text</Text>
                  </>
                ) : (
                  <Text style={t.link} onPress={() => setOpen(s.key)}>Preview and Send</Text>
                )}
              </Card>
            )
          })}
          <Text style={t.small}>To change a leaflet's wording, open Patient Leaflets in your clinic dashboard on the website.</Text>
        </>
      )
    }}</Screen>
    </View>
  )
}
