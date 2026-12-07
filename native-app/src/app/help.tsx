// Help in a Crisis (7 Dec 2026, same as dentistinindia.in/help): ask
// dentists in your city to lend equipment or cover your clinic; offer help;
// the asker accepts an offer and both see each other's number.
import { useState } from 'react'
import { Alert, Linking, Text, TextInput, View } from 'react-native'
import { Avatar, Button, Card, Chip, tap } from '../components/ui'
import { NotReady, Screen, t, useLoad } from '../components/Screen'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { timeAgo } from '../lib/format'
import { C } from '../lib/theme'

interface Person { id: string; name: string; slug: string; photo: string | null; phone: string | null }
interface Req {
  id: string; kind: string; kindLabel: string; body: string; place: string; area: string | null; neededBy: string | null
  createdAt: string; status: 'open' | 'resolved' | 'closed'; offers: number; requester: Person; mine: boolean
  myOffer: { status: 'offered' | 'accepted' } | null
  offerList: Array<{ id: string; note: string | null; status: 'offered' | 'accepted'; by: Person }>
}
interface Data { enabled: boolean; city: string; kinds: Array<{ key: string; label: string; example: string }>; mine: Req[]; others: Req[] }

const wa = (p: string) => Linking.openURL(`https://wa.me/${p.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`)

export default function HelpScreen() {
  const load = useLoad<Data>('/api/app/help')
  const [kind, setKind] = useState('equipment')
  const [body, setBody] = useState('')
  const [area, setArea] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask() {
    setBusy(true)
    try { await send('/api/help', { kind, body, area }); setBody(''); setArea(''); Alert.alert('Sent', 'Dentists near you will see it.'); load.reload() }
    catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Screen title="Help a Colleague" load={load}>{() => {
      const d = load.data!
      if (!d.enabled) return <NotReady what="Help in a Crisis" />
      const ex = d.kinds.find(k => k.key === kind)?.example
      return (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={t.h}>Ask Dentists{d.city ? ` in ${d.city}` : ' Near You'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{d.kinds.map(k => <Chip key={k.key} label={k.label} on={kind === k.key} onPress={() => setKind(k.key)} />)}</View>
            <TextInput value={body} onChangeText={setBody} placeholder={ex} placeholderTextColor={C.faint} multiline maxLength={600} style={[t.input, { minHeight: 80, textAlignVertical: 'top' }]} />
            <TextInput value={area} onChangeText={setArea} placeholder="Your area (optional)" placeholderTextColor={C.faint} maxLength={80} style={t.input} />
            <Button label="Ask for Help" busy={busy} disabled={body.trim().length < 10} onPress={ask} />
          </Card>
          {d.mine.map(r => <MyRequest key={r.id} r={r} reload={load.reload} />)}
          <Text style={t.h}>Colleagues Asking</Text>
          {d.others.length === 0 ? <Text style={t.sub}>Nobody near you needs help right now.</Text> : d.others.map(r => <OtherRequest key={r.id} r={r} reload={load.reload} />)}
        </>
      )
    }}</Screen>
  )
}

function Head({ r }: { r: Req }) {
  return (
    <>
      <View style={[t.row, { justifyContent: 'space-between' }]}>
        <Text style={[t.pill, { backgroundColor: C.redSoft, color: '#991B1B' }]}>{r.kindLabel}</Text>
        <Text style={t.small}>{timeAgo(r.createdAt)}{r.status !== 'open' ? ` · ${r.status === 'resolved' ? 'Sorted' : 'Closed'}` : ''}</Text>
      </View>
      <Text style={t.body} selectable>{r.body}</Text>
      <Text style={t.small}>{[r.area, r.place].filter(Boolean).join(', ')}{r.neededBy ? ` · needed by ${r.neededBy}` : ''}</Text>
    </>
  )
}

function MyRequest({ r, reload }: { r: Req; reload: () => void }) {
  const act = (path: string, body: object) => send(path, body).then(reload, e => Alert.alert('Could not save', (e as Error).message))
  return (
    <Card style={{ gap: 8, borderColor: C.teal }}>
      <Text style={t.small}>Your request</Text>
      <Head r={r} />
      {r.offerList.length === 0 ? <Text style={t.sub}>No offers yet.</Text> : r.offerList.map(o => (
        <View key={o.id} style={[t.row, { backgroundColor: C.bg, borderRadius: 12, padding: 10 }]}>
          <Avatar name={o.by.name} photo={o.by.photo} size={34} />
          <View style={{ flex: 1 }}>
            <Text style={t.name} onPress={() => { tap(); openDentist(o.by.slug) }}>{o.by.name}</Text>
            {!!o.note && <Text style={t.sub}>{o.note}</Text>}
          </View>
          {o.status === 'accepted'
            ? (o.by.phone ? <Text style={t.link} onPress={() => wa(o.by.phone!)}>WhatsApp</Text> : <Text style={t.small}>Accepted</Text>)
            : r.status === 'open' ? <Text style={t.link} onPress={() => act('/api/help/accept', { offerId: o.id })}>Accept</Text> : null}
        </View>
      ))}
      {r.status === 'open' && (
        <View style={[t.row, { gap: 16 }]}>
          <Text style={t.link} onPress={() => act('/api/help/close', { requestId: r.id, resolved: true })}>Sorted, Thanks</Text>
          <Text style={[t.link, { color: C.mute }]} onPress={() => act('/api/help/close', { requestId: r.id, resolved: false })}>Close</Text>
        </View>
      )}
    </Card>
  )
}

function OtherRequest({ r, reload }: { r: Req; reload: () => void }) {
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  async function offer() {
    setBusy(true)
    try { await send('/api/help/offer', { requestId: r.id, note }); reload() }
    catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Card style={{ gap: 8 }}>
      <View style={t.row}>
        <Avatar name={r.requester.name} photo={r.requester.photo} size={34} />
        <Text style={[t.name, { flex: 1 }]} onPress={() => { tap(); openDentist(r.requester.slug) }}>{r.requester.name}</Text>
      </View>
      <Head r={r} />
      {r.myOffer ? (
        r.myOffer.status === 'accepted'
          ? (r.requester.phone ? <Button label="WhatsApp Them" kind="ghost" onPress={() => wa(r.requester.phone!)} /> : <Text style={t.link}>They accepted your offer ✓</Text>)
          : <Text style={t.link}>You offered to help ✓</Text>
      ) : r.status === 'open' ? (
        open ? (
          <>
            <TextInput value={note} onChangeText={setNote} placeholder="How you can help (optional)" placeholderTextColor={C.faint} maxLength={300} style={t.input} />
            <Button label="Offer Help" busy={busy} onPress={offer} />
          </>
        ) : <Button label="I Can Help" kind="ghost" onPress={() => setOpen(true)} />
      ) : null}
    </Card>
  )
}
