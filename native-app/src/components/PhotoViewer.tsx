// Full-screen photos: swipe left/right, label and caption at the bottom.
// iPhone also pinches to zoom (Android zoom comes with the phase 3 gestures work).
import { useEffect, useRef, useState } from 'react'
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { tap } from './ui'

export interface ViewerPhoto { url: string; label?: string | null; caption?: string | null }

export function PhotoViewer({ photos, index, onClose }: { photos: ViewerPhoto[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [at, setAt] = useState(index ?? 0)
  const list = useRef<FlatList<ViewerPhoto>>(null)
  useEffect(() => { if (index !== null) setAt(index) }, [index])

  const cur = photos[at]
  return (
    <Modal visible={index !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent transparent={false}>
      <View style={st.wrap}>
        <FlatList
          ref={list}
          data={photos}
          horizontal
          pagingEnabled
          initialScrollIndex={index ?? 0}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(p, i) => `${p.url}-${i}`}
          onMomentumScrollEnd={e => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <ScrollView style={{ width, height }} contentContainerStyle={{ flex: 1, justifyContent: 'center' }} maximumZoomScale={4} minimumZoomScale={1} centerContent>
              <Image source={item.url} style={{ width, height: height * 0.8 }} contentFit="contain" transition={120} />
            </ScrollView>
          )}
        />
        <View style={[st.top, { paddingTop: insets.top + 8 }]}>
          <Text style={st.count}>{at + 1} / {photos.length}</Text>
          <Pressable onPress={() => { tap(); onClose() }} hitSlop={12} style={st.close} accessibilityLabel="Close photos">
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
        {cur && (cur.label || cur.caption) ? (
          <View style={[st.bottom, { paddingBottom: insets.bottom + 16 }]}>
            {cur.label ? <Text style={st.label}>{cur.label}</Text> : null}
            {cur.caption ? <Text style={st.caption}>{cur.caption}</Text> : null}
          </View>
        ) : null}
      </View>
    </Modal>
  )
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  count: { color: '#fff', fontSize: 15, fontWeight: '700' },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 16, backgroundColor: 'rgba(0,0,0,0.55)' },
  label: { color: '#99F6E4', fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  caption: { color: '#fff', fontSize: 15, marginTop: 4, lineHeight: 21 },
})
