// The 2-minute brief card (7 Dec 2026), shown on the Brief screen and on
// Home. One case, one tip and one question; ticks are kept per day.
import { useEffect, useState } from 'react'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Button, Card, tap } from './ui'
import { t } from './Screen'
import { SayThanks } from './SayThanks'
import { send } from '../lib/api'
import { openDentist } from '../lib/links'
import { C } from '../lib/theme'
import { count } from '../lib/format'

type Key = 'case' | 'tip' | 'question'
export interface Brief {
  date: string; dateLabel: string
  caseItem: { id: string | null; title: string; summary: string; specialtyLabel: string | null; author: string; replies: number; likes: number } | null
  tip: { text: string; by: { name: string; slug: string } | null; caseId: string | null; thanks: number; commentId: string | null }
  question: { kind: 'post' | 'case'; id: string; text: string; author: string; replies: number } | null
}

export function BriefCard({ brief, full }: { brief: Brief; full?: boolean }) {
  const key = `din-brief:${brief.date}`
  const keys: Key[] = (['case', 'tip', 'question'] as Key[]).filter(k => k === 'tip' || (k === 'case' ? !!brief.caseItem : !!brief.question))
  const [done, setDone] = useState<Set<Key>>(new Set())
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [answered, setAnswered] = useState(false)
  useEffect(() => { AsyncStorage.getItem(key).then(r => { if (r) setDone(new Set(JSON.parse(r) as Key[])) }).catch(() => {}) }, [key])
  const tick = (k: Key) => setDone(prev => {
    if (prev.has(k)) return prev
    const next = new Set(prev); next.add(k)
    AsyncStorage.setItem(key, JSON.stringify(Array.from(next))).catch(() => {})
    return next
  })
  const all = keys.every(k => done.has(k))

  async function sendAnswer() {
    if (!brief.question || answer.trim().length < 2) return
    setBusy(true)
    try { await send(`/api/network-posts/${brief.question.id}/replies`, { body: answer.trim() }); setAnswered(true); setAnswer(''); tick('question') }
    catch (e) { Alert.alert('Could not send', (e as Error).message) }
    finally { setBusy(false) }
  }
  const openCase = (id: string | null, k: Key) => { if (!id) return; tap(); tick(k); router.push({ pathname: '/case/[id]', params: { id } }) }

  if (all && !full) {
    return (
      <Card style={{ gap: 4 }}>
        <Text style={t.h}>Done for today ✓</Text>
        <Text style={t.sub}>A new brief is ready every morning.</Text>
      </Card>
    )
  }
  const mark = (k: Key) => <Text style={{ fontSize: 13, fontWeight: '800', color: done.has(k) ? C.tealDark : C.faint }}>{done.has(k) ? '✓ Done' : '○'}</Text>
  return (
    <Card style={{ gap: 14 }}>
      <View>
        <Text style={t.h}>Your 2-Minute Brief</Text>
        <Text style={t.small}>{brief.dateLabel} · {keys.filter(k => done.has(k)).length} of {keys.length} done</Text>
      </View>
      {brief.caseItem && (
        <Pressable onPress={() => openCase(brief.caseItem!.id, 'case')} style={{ gap: 4 }}>
          <View style={[t.row, { justifyContent: 'space-between' }]}><Text style={t.pill}>Case of the Day{brief.caseItem.specialtyLabel ? ` · ${brief.caseItem.specialtyLabel}` : ''}</Text>{mark('case')}</View>
          <Text style={t.name}>{brief.caseItem.title}</Text>
          {!!brief.caseItem.summary && <Text style={t.sub} numberOfLines={3}>{brief.caseItem.summary}</Text>}
          <Text style={t.small}>{brief.caseItem.author} · {count(brief.caseItem.replies, 'reply', 'replies')} · {count(brief.caseItem.likes, 'like')}</Text>
        </Pressable>
      )}
      <View style={t.divider} />
      <View style={{ gap: 6 }}>
        <View style={[t.row, { justifyContent: 'space-between' }]}><Text style={t.pill}>Tip</Text>{mark('tip')}</View>
        <Text style={t.body}>{brief.tip.text}</Text>
        {brief.tip.by && <Text style={t.small} onPress={() => { tap(); openDentist(brief.tip.by!.slug) }}>From {brief.tip.by.name}{brief.tip.thanks ? ` · ${brief.tip.thanks} thanked` : ''}</Text>}
        <View style={[t.row, { gap: 16 }]}>
          {!done.has('tip') && <Text style={t.link} onPress={() => { tap(); tick('tip') }}>Got It</Text>}
          {brief.tip.commentId && <SayThanks commentId={brief.tip.commentId} />}
          {brief.tip.caseId && <Text style={t.link} onPress={() => openCase(brief.tip.caseId, 'tip')}>See the Case</Text>}
        </View>
      </View>
      {brief.question && (
        <>
          <View style={t.divider} />
          <View style={{ gap: 6 }}>
            <View style={[t.row, { justifyContent: 'space-between' }]}><Text style={t.pill}>A Colleague Asks</Text>{mark('question')}</View>
            <Text style={t.body}>{brief.question.text}</Text>
            <Text style={t.small}>{brief.question.author} · {count(brief.question.replies, 'reply', 'replies')}</Text>
            {brief.question.kind === 'case' ? (
              <Button label="Answer on the Case" kind="ghost" onPress={() => openCase(brief.question!.id, 'question')} />
            ) : answered ? (
              <Text style={t.link}>Thanks, your answer is posted.</Text>
            ) : (
              <>
                <TextInput value={answer} onChangeText={setAnswer} placeholder="Your answer" placeholderTextColor={C.faint} multiline maxLength={1000} style={[t.input, { minHeight: 70, textAlignVertical: 'top' }]} />
                <View style={[t.row, { gap: 10 }]}>
                  <Button label="Answer" busy={busy} disabled={answer.trim().length < 2} onPress={sendAnswer} style={{ flex: 1 }} />
                  <Button label="Skip" kind="ghost" onPress={() => tick('question')} />
                </View>
              </>
            )}
          </View>
        </>
      )}
    </Card>
  )
}
