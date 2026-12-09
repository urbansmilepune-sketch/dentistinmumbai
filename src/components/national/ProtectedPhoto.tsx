'use client'

// A posted photo (case, post, community post, contest entry) with the
// browser's own "Save image", drag-out and long-press menu turned off
// (9 Dec 2026). Saving goes through the Save button instead, which gives
// the copy with the dentistIN mark (src/lib/photoMark.tsx). This can't stop
// a screenshot; it only makes the marked copy the easy one.

import type { CSSProperties } from 'react'

export default function ProtectedPhoto({ src, alt, style, loading }: { src: string; alt: string; style?: CSSProperties; loading?: 'lazy' | 'eager' }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary photo, already sized
    <img
      src={src}
      alt={alt}
      loading={loading}
      draggable={false}
      onContextMenu={e => e.preventDefault()}
      style={{ ...style, WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
    />
  )
}
