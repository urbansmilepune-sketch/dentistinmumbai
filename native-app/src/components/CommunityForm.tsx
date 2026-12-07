// Start or edit a community (7 Dec 2026, same fields as the website):
// name, type, privacy, college, about and rules.
import { useState } from 'react'
import { Alert, Text, TextInput, View } from 'react-native'
import { Button, Card, Chip } from './ui'
import { t } from './Screen'
import { send } from '../lib/api'
import { C } from '../lib/theme'

export interface Choice { slug: string; label: string; line?: string }
export interface CommunityDetails { name: string; about: string; rules: string; kind: string; privacy: string; college: string }

export function CommunityForm({ kinds, privacy, city, initial, communityId, onDone }: {
  kinds: Choice[]; privacy: Choice[]; city: string | null
  initial: CommunityDetails; communityId?: string
  onDone: (r: { slug?: string }) => void
}) {
  const [d, setD] = useState<CommunityDetails>(initial)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof CommunityDetails) => (v: string) => setD(x => ({ ...x, [k]: v }))
  async function save() {
    setBusy(true)
    try {
      const body = { ...d, city }
      const r = communityId
        ? await send<{ slug?: string }>(`/api/communities/${communityId}`, body, 'PATCH')
        : await send<{ slug?: string }>('/api/communities', body)
      onDone(r)
    } catch (e) { Alert.alert('Could not save', (e as Error).message) }
    finally { setBusy(false) }
  }
  const field = (label: string, k: keyof CommunityDetails, ph: string, max: number, multi = false) => (
    <View style={{ gap: 6 }}>
      <Text style={t.name}>{label}</Text>
      <TextInput value={d[k]} onChangeText={set(k)} placeholder={ph} placeholderTextColor={C.faint} maxLength={max} multiline={multi}
        style={[t.input, multi && { minHeight: 80, textAlignVertical: 'top' }]} />
    </View>
  )
  return (
    <Card style={{ gap: 14 }}>
      {field('Name', 'name', 'e.g. Pune Endo Study Club', 60)}
      <View style={{ gap: 6 }}>
        <Text style={t.name}>Type</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{kinds.map(k => <Chip key={k.slug} label={k.label} on={d.kind === k.slug} onPress={() => set('kind')(k.slug)} />)}</View>
      </View>
      {d.kind === 'college_batch' && field('College', 'college', 'Your dental college', 120)}
      <View style={{ gap: 6 }}>
        <Text style={t.name}>Who Can Join</Text>
        {privacy.map(p => (
          <Text key={p.slug} onPress={() => set('privacy')(p.slug)}
            style={{ borderWidth: 1.5, borderColor: d.privacy === p.slug ? C.teal : C.line, borderRadius: 12, padding: 10, color: C.ink, lineHeight: 19 }}>
            <Text style={{ fontWeight: '800' }}>{d.privacy === p.slug ? '● ' : '○ '}{p.label}</Text>{p.line ? `\n${p.line}` : ''}
          </Text>
        ))}
      </View>
      {field('About', 'about', 'What members share and learn here', 600, true)}
      {field('Rules', 'rules', 'Group rules', 600, true)}
      <Button label={communityId ? 'Save Changes' : 'Start Community'} busy={busy} disabled={d.name.trim().length < 4} onPress={save} />
    </Card>
  )
}
