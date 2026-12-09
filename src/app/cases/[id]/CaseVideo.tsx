'use client'

// "Technique Video" on the case page (9 Dec 2026). Shows a still with a
// play button; the YouTube / Instagram player loads only when tapped, so
// the page stays fast and nothing is sent to YouTube until then. The case
// author can add, change or remove the link here too.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { parseCaseVideo } from '@/lib/caseVideo'
import VideoLinkField from '@/components/national/VideoLinkField'

export default function CaseVideo({ caseId, url, isOwner }: { caseId: string; url: string | null; isOwner: boolean }) {
  const router = useRouter()
  const video = parseCaseVideo(url)
  const [playing, setPlaying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(url || '')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!video && !isOwner) return null

  function play() {
    setPlaying(true)
    fetch(`/api/cases/${caseId}/video`, { method: 'POST' }).catch(() => {})
  }

  async function save(remove = false) {
    setErr('')
    setBusy(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/video`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(remove ? { video_url: '' } : { video_url: draft.trim(), video_consent: consent }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j?.error || 'Could not save right now'); setBusy(false); return }
      setEditing(false)
      setPlaying(false)
      router.refresh()
    } catch {
      setErr('Network error. Please try again.')
    }
    setBusy(false)
  }

  const box: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 18, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 10 }
  const linkBtn: React.CSSProperties = { background: 'none', border: 'none', padding: '8px 0', minHeight: 40, color: '#1877F2', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }

  if (editing || (!video && isOwner)) {
    if (!editing) {
      return (
        <section style={{ ...box, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <VideoIcon />
          <div style={{ flex: 1, fontSize: 14, color: '#475569' }}>Show how you did a step with a YouTube or Instagram video.</div>
          <button type="button" onClick={() => setEditing(true)} style={linkBtn}>Add a Video Link</button>
        </section>
      )
    }
    return (
      <section style={box}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <VideoIcon />
          <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F172A', margin: 0, flex: 1 }}>{video ? 'Change Video' : 'Add a Video Link'}</h2>
        </div>
        <VideoLinkField value={draft} onChange={setDraft} consent={consent} onConsent={setConsent} />
        {err && <div role="alert" style={{ fontSize: 13, color: '#9A4A0C', fontWeight: 600 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" disabled={busy || !draft.trim() || !consent} onClick={() => save()}
            style={{ minHeight: 44, padding: '0 18px', borderRadius: 10, border: 'none', background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: busy || !draft.trim() || !consent ? 0.55 : 1, fontFamily: 'var(--font-body)' }}>
            {busy ? 'Saving…' : 'Save Video'}
          </button>
          <button type="button" onClick={() => { setEditing(false); setDraft(url || ''); setErr('') }}
            style={{ minHeight: 44, padding: '0 18px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F172A', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Cancel</button>
          {video && <button type="button" disabled={busy} onClick={() => save(true)} style={{ ...linkBtn, color: '#9A4A0C' }}>Remove Video</button>}
        </div>
      </section>
    )
  }

  if (!video) return null
  const portrait = video.provider === 'instagram'
  return (
    <section style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <VideoIcon />
        <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 16, color: '#0F172A', margin: 0, flex: 1 }}>Technique Video</h2>
        {isOwner && <button type="button" onClick={() => setEditing(true)} style={{ ...linkBtn, fontSize: 13 }}>Change</button>}
      </div>
      <div style={{ width: '100%', maxWidth: portrait ? 400 : undefined, margin: portrait ? '0 auto' : undefined }}>
        {playing ? (
          <iframe
            src={video.embedUrl}
            title={`${video.label} video`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ display: 'block', width: '100%', aspectRatio: portrait ? '9 / 16' : '16 / 9', maxHeight: portrait ? 720 : undefined, border: 0, borderRadius: 12, background: '#0F172A' }}
          />
        ) : (
          <button type="button" onClick={play} aria-label={`Play ${video.label} video`}
            style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', aspectRatio: portrait ? '4 / 5' : '16 / 9', border: 0, borderRadius: 12, background: '#0F172A', overflow: 'hidden', cursor: 'pointer', padding: 0 }}>
            {video.thumb && <img src={video.thumb} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }} />}
            <svg width="64" height="64" viewBox="0 0 24 24" aria-hidden="true" style={{ position: 'relative' }}><circle cx="12" cy="12" r="11" fill="#fff" /><path d="M10 7.5l6.5 4.5-6.5 4.5z" fill="#0F172A" /></svg>
          </button>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, color: '#475569' }}>
        <span>Plays here · from {video.label}</span>
        <a href={video.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, color: '#1877F2', textDecoration: 'none' }}>Open in {video.label}</a>
      </div>
      {!playing && <div style={{ fontSize: 12.5, color: '#475569' }}>Nothing loads until you tap play, so the page stays fast.</div>}
    </section>
  )
}

function VideoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1877F2" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="5" width="15" height="14" rx="2" /><path d="M17 10l5-3v10l-5-3z" />
    </svg>
  )
}
