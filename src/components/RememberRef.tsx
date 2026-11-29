'use client'

import { useEffect } from 'react'
import { captureRef } from '@/lib/inviteClient'

// Dentist landing pages only (never patient pages): if the link carried
// ?ref=CODE, keep it on this phone for 30 days so a signup or claim made
// later still credits the channel that brought the dentist.
export default function RememberRef() {
  useEffect(() => { captureRef() }, [])
  return null
}
