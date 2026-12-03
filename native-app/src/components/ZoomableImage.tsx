// A photo you can pinch to zoom (up to 4x), drag while zoomed, and
// double-tap to zoom in or back out. Built on React Native's own touch
// handling, so it works on Android and iPhone with no extra native module.
import { useMemo, useRef } from 'react'
import { Animated, PanResponder, type GestureResponderEvent } from 'react-native'
import { Image } from 'expo-image'

const MAX = 4
const DOUBLE_TAP_MS = 260

function dist(e: GestureResponderEvent): number {
  const [a, b] = e.nativeEvent.touches
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0
}

export function ZoomableImage({ uri, width, height, onZoomChange }: {
  uri: string; width: number; height: number; onZoomChange?: (zoomed: boolean) => void
}) {
  const scale = useRef(new Animated.Value(1)).current
  const tx = useRef(new Animated.Value(0)).current
  const ty = useRef(new Animated.Value(0)).current
  const s = useRef({ scale: 1, x: 0, y: 0, startScale: 1, startDist: 0, startX: 0, startY: 0, lastTap: 0, pinching: false })

  const clampPan = (x: number, y: number, k: number) => {
    const mx = (width * (k - 1)) / 2
    const my = (height * (k - 1)) / 2
    return [Math.max(-mx, Math.min(mx, x)), Math.max(-my, Math.min(my, y))]
  }

  const set = (k: number, x: number, y: number, animate: boolean) => {
    const st = s.current
    const was = st.scale > 1.01
    st.scale = k; st.x = x; st.y = y
    if (animate) {
      Animated.parallel([
        Animated.spring(scale, { toValue: k, useNativeDriver: true, friction: 7 }),
        Animated.spring(tx, { toValue: x, useNativeDriver: true, friction: 7 }),
        Animated.spring(ty, { toValue: y, useNativeDriver: true, friction: 7 }),
      ]).start()
    } else {
      scale.setValue(k); tx.setValue(x); ty.setValue(y)
    }
    if (was !== k > 1.01) onZoomChange?.(k > 1.01)
  }

  const responder = useMemo(() => PanResponder.create({
    // Take the touch for two fingers, or one finger once zoomed (to drag).
    onStartShouldSetPanResponder: e => e.nativeEvent.touches.length >= 2 || s.current.scale > 1.01,
    onMoveShouldSetPanResponder: e => e.nativeEvent.touches.length >= 2 || s.current.scale > 1.01,
    onPanResponderTerminationRequest: () => s.current.scale <= 1.01,
    onPanResponderGrant: e => {
      const st = s.current
      st.startScale = st.scale; st.startX = st.x; st.startY = st.y
      st.startDist = dist(e); st.pinching = st.startDist > 0
    },
    onPanResponderMove: (e, g) => {
      const st = s.current
      if (e.nativeEvent.touches.length >= 2) {
        const d = dist(e)
        if (!st.pinching) { st.pinching = true; st.startDist = d; st.startScale = st.scale; return }
        const k = Math.max(1, Math.min(MAX, st.startScale * (d / (st.startDist || d))))
        const [x, y] = clampPan(st.startX, st.startY, k)
        set(k, x, y, false)
      } else if (st.scale > 1.01 && !st.pinching) {
        const [x, y] = clampPan(st.startX + g.dx, st.startY + g.dy, st.scale)
        set(st.scale, x, y, false)
      }
    },
    onPanResponderRelease: () => {
      const st = s.current
      st.pinching = false
      if (st.scale < 1.05) set(1, 0, 0, true)
    },
  }), [width, height])

  // Double-tap: zoom to 2.5x, or back to normal.
  const onTouchEnd = (e: GestureResponderEvent) => {
    if (e.nativeEvent.touches.length > 0) return
    const st = s.current
    const now = Date.now()
    if (now - st.lastTap < DOUBLE_TAP_MS) {
      st.lastTap = 0
      if (st.scale > 1.01) set(1, 0, 0, true)
      else set(2.5, 0, 0, true)
    } else {
      st.lastTap = now
    }
  }

  return (
    <Animated.View
      {...responder.panHandlers}
      onTouchEnd={onTouchEnd}
      style={{ width, height, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }}
    >
      <Image source={uri} style={{ width, height }} contentFit="contain" transition={120} />
    </Animated.View>
  )
}
