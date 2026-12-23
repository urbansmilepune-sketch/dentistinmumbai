'use client'

// Tab glide (23 Dec 2026): one highlight that slides to the selected tab
// instead of each tab drawing its own. Put listRef on the tablist (it must be
// position: relative) and render <span style={glideStyle} /> inside it. The
// selected tab is found by aria-selected="true". Until the first measure
// (server HTML, first paint) `ready` is false, so tabs keep drawing their own
// highlight and nothing flashes.

import { useLayoutEffect, useRef, useState } from 'react'

export function useGlide(activeKey: string) {
  const listRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ x: number; w: number } | null>(null)
  const [animate, setAnimate] = useState(false)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () => {
      const tab = list.querySelector<HTMLElement>('[aria-selected="true"]')
      if (tab) setBox({ x: tab.offsetLeft, w: tab.offsetWidth })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(list)
    return () => ro.disconnect()
  }, [activeKey])

  // Slide only after the first placement, never on load.
  useLayoutEffect(() => {
    if (box && !animate) {
      const id = requestAnimationFrame(() => setAnimate(true))
      return () => cancelAnimationFrame(id)
    }
  }, [box, animate])

  const glideStyle: React.CSSProperties = {
    position: 'absolute', left: 0, width: box?.w ?? 0,
    transform: `translateX(${box?.x ?? 0}px)`,
    opacity: box ? 1 : 0,
    transition: animate ? 'transform .32s cubic-bezier(.2,.8,.2,1), width .32s cubic-bezier(.2,.8,.2,1)' : 'none',
    pointerEvents: 'none',
  }
  return { listRef, glideStyle, ready: !!box }
}
