'use client'
// Like button on a contest entry. Only verified dentists can like; the
// server says why when someone else taps it.
import { useEffect, useState } from 'react'
import { ui } from './styles'
import { captureRef } from '@/lib/inviteClient'

export default function LikeButton({ entryId, liked: start, likes: startLikes, disabled }: {
  entryId: string; liked: boolean; likes: number; disabled?: boolean
}) {
  const [liked, setLiked] = useState(start)
  const [likes, setLikes] = useState(startLikes)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Remember ?ref=CONTEST-WA so a dentist who joins from here is counted.
  useEffect(() => { captureRef() }, [])
  const toggle = async () => {
    setBusy(true); setError(null)
    try {
      const r = await fetch(`/api/contests/entries/${entryId}/like`, { method: 'POST' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not save.')
      setLiked(d.liked)
      setLikes(n => n + (d.liked ? 1 : -1))
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button type="button" onClick={toggle} disabled={busy || disabled} aria-pressed={liked}
        style={liked ? { ...ui.btn, width: '100%' } : { ...ui.btnGhost, width: '100%', color: '#1D4ED8', borderColor: '#1D4ED8' }}>
        {liked ? `Liked · ${likes}` : `Like · ${likes}`}
      </button>
      {error && <span role="alert" style={{ fontSize: 13, color: '#B91C1C', lineHeight: 1.4 }}>{error}</span>}
    </div>
  )
}
