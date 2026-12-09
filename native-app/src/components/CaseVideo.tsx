// "Technique Video" on a case (9 Dec 2026): a still with a play button; the
// YouTube / Instagram player loads in a small web view only when tapped.
// YouTube needs to know which site embeds it, so the player page is given
// dentistinindia.in as its address (without it, YouTube shows error 153).
import { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { WebView } from 'react-native-webview'
import { tap } from './ui'
import { send } from '../lib/api'
import { API_URL } from '../lib/config'
import { C } from '../lib/theme'
import type { CaseDetail } from '../lib/types'

type Video = NonNullable<CaseDetail['video']>

function playerHtml(v: Video): string {
  const src = v.embedUrl.replace(/"/g, '&quot;')
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#0F172A}iframe{border:0;width:100%;height:100%}</style></head>`
    + `<body><iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`
}

export function CaseVideo({ caseId, video }: { caseId: string; video: Video }) {
  const [playing, setPlaying] = useState(false)
  const portrait = video.provider === 'instagram'

  function play() {
    tap()
    setPlaying(true)
    send(`/api/cases/${caseId}/video`).catch(() => {})
  }

  return (
    <View style={st.wrap}>
      <View style={st.head}>
        <Ionicons name="videocam-outline" size={18} color={C.tealDark} />
        <Text style={st.title}>Technique Video</Text>
      </View>
      <View style={[st.frame, { aspectRatio: portrait ? (playing ? 9 / 16 : 4 / 5) : 16 / 9 }]}>
        {playing ? (
          <WebView
            source={{ html: playerHtml(video), baseUrl: API_URL }}
            style={{ flex: 1, backgroundColor: '#0F172A' }}
            allowsInlineMediaPlayback
            allowsFullscreenVideo
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            originWhitelist={['*']}
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={req => {
              // Taps on "Watch on YouTube" etc. open the YouTube / Instagram app.
              if (req.isTopFrame && req.url !== 'about:blank' && !req.url.startsWith(API_URL)) {
                Linking.openURL(req.url).catch(() => {})
                return false
              }
              return true
            }}
          />
        ) : (
          <Pressable onPress={play} accessibilityRole="button" accessibilityLabel={`Play ${video.label} video`} style={st.cover}>
            {video.thumb ? <Image source={video.thumb} style={[StyleSheet.absoluteFill, { opacity: 0.85 }]} contentFit="cover" /> : null}
            <View style={st.play}><Ionicons name="play" size={30} color="#0F172A" style={{ marginLeft: 4 }} /></View>
          </Pressable>
        )}
      </View>
      <View style={st.foot}>
        <Text style={st.meta}>Plays here · from {video.label}</Text>
        <Pressable hitSlop={8} onPress={() => { tap(); Linking.openURL(video.url).catch(() => {}) }}>
          <Text style={st.open}>Open in {video.label}</Text>
        </Pressable>
      </View>
    </View>
  )
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 15, fontWeight: '800', color: C.ink },
  frame: { width: '100%', borderRadius: 12, overflow: 'hidden', backgroundColor: '#0F172A' },
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { fontSize: 12.5, color: C.mute },
  open: { fontSize: 13, fontWeight: '700', color: C.tealDark, paddingVertical: 6 },
})
