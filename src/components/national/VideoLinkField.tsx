'use client'

// "Add a Video Link" box (9 Dec 2026) for Post a Case and for adding a
// video to a case already posted. Paste a YouTube or Instagram Reel link;
// we show what we found, and the dentist confirms the patient can't be
// identified. Nothing is uploaded: YouTube / Instagram host the video.

import { useEffect, useState } from 'react'
import { parseCaseVideo, VIDEO_LINK_HELP } from '@/lib/caseVideo'

type Found = { ok: boolean; title?: string | null; label?: string; thumb?: string | null; error?: string }

export default function VideoLinkField({ value, onChange, consent, onConsent }: {
  value: string
  onChange: (v: string) => void
  consent: boolean
  onConsent: (v: boolean) => void
}) {
  // The server's answer (private / deleted check + title), for one link.
  const [server, setServer] = useState<{ url: string; res: Found } | null>(null)
  const trimmed = value.trim()
  const parsed = trimmed ? parseCaseVideo(trimmed) : null
  const found: Found | null = !trimmed ? null
    : !parsed ? { ok: false, error: VIDEO_LINK_HELP }
    : server?.url === trimmed ? server.res
    : { ok: true, label: parsed.label, thumb: parsed.thumb, title: null }

  useEffect(() => {
    if (!trimmed || !parseCaseVideo(trimmed)) return
    let alive = true
    const t = setTimeout(() => {
      fetch(`/api/cases/video-check?url=${encodeURIComponent(trimmed)}`)
        .then(r => r.json()).then((j: Found) => { if (alive && j && typeof j.ok === 'boolean') setServer({ url: trimmed, res: j }) })
        .catch(() => {})
    }, 400)
    return () => { alive = false; clearTimeout(t) }
  }, [trimmed])

  async function paste() {
    try { const t = await navigator.clipboard.readText(); if (t) onChange(t.trim()) } catch { /* no clipboard permission */ }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, margin: 0 }}>
        Show how you did a step. Paste a YouTube or Instagram Reel link. We don&apos;t upload videos, so it stays light on your data.
      </p>
      <label htmlFor="case-video" style={{ fontSize: 12, fontWeight: 700, color: '#0F172A' }}>Video Link</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input id="case-video" value={value} onChange={e => onChange(e.target.value)} inputMode="url" autoComplete="off"
          placeholder="youtube.com/... or instagram.com/reel/..."
          style={{ flex: 1, minWidth: 0, minHeight: 44, padding: '0 12px', fontSize: 16, borderRadius: 10, border: `1.5px solid ${found && !found.ok ? '#EF8232' : '#CBD5E1'}`, fontFamily: 'var(--font-body)', boxSizing: 'border-box', color: '#0F172A' }} />
        <button type="button" onClick={paste}
          style={{ minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1.5px solid #1877F2', background: '#fff', color: '#1877F2', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Paste</button>
      </div>

      {found && !found.ok && (
        <div role="alert" style={{ fontSize: 13, color: '#9A4A0C', fontWeight: 600, lineHeight: 1.45 }}>{found.error}</div>
      )}
      {found?.ok && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: 8 }}>
          <div style={{ width: 96, height: 56, borderRadius: 8, background: '#0F172A', flexShrink: 0, position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {found.thumb && <img src={found.thumb} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }} />}
            <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" style={{ position: 'relative' }}><circle cx="12" cy="12" r="11" fill="#fff" /><path d="M10 8l6 4-6 4z" fill="#0F172A" /></svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{found.title || `${found.label || 'Video'} Video`}</div>
            <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>{found.label === 'Instagram' ? 'Instagram Reel' : found.label} · Video Found</div>
          </div>
          <button type="button" onClick={() => onChange('')} aria-label="Remove video"
            style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      )}

      {trimmed && (
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.45, color: '#0F172A', background: '#FFF7ED', borderRadius: 10, padding: 10, cursor: 'pointer' }}>
          <input type="checkbox" checked={consent} onChange={e => onConsent(e.target.checked)} style={{ width: 18, height: 18, margin: '2px 0 0', accentColor: '#1877F2', flexShrink: 0 }} />
          <span>No patient face, name or voice that can identify them is in this video, or I have the patient&apos;s written consent.</span>
        </label>
      )}
      <p style={{ fontSize: 12, color: '#475569', margin: 0 }}>One video per case. Only public or unlisted YouTube videos and public Instagram Reels play here.</p>
    </div>
  )
}
