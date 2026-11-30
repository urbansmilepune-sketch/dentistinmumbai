'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { trackPixelPageView } from '@/lib/metaPixel'

// Mount ONLY on dentist registration pages (/for-dentists, /for-dentists/register,
// /join). Never on patient pages. Sends one PageView per page shown; does
// nothing when NEXT_PUBLIC_META_PIXEL_ID is unset. See src/lib/metaPixel.ts.
export default function MetaPixel() {
  const pathname = usePathname()
  useEffect(() => { trackPixelPageView() }, [pathname])
  return null
}
