'use client'

// Post box inside a community (6 Dec 2026, mockup screen 2): Case, Question,
// Poll, Post, and Event for the admin and moderators. Case photos need the
// patient consent tick. No phone numbers (checked on the server too).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

type Kind = 'case' | 'question' | 'poll' | 'post' | 'event'
const LABEL: Record<Kind, string> = { case: 'Case', question: 'Question', poll: 'Poll', post: 'Post', event: 'Event' }
const BODY_HINT: Record<Kind, string> = {
  case: 'Age, complaint, findings and what you are unsure about. No patient name.',
  question: 'Ask the members, e.g. "Which sealer do you use for single-visit RCT?"',
  poll: 'What are you asking? Add 2 to 4 choices below.',
  post: 'Share a tip, an article or something you learned this week',
  event: 'What will happen, who should come, what to bring',
}

export default function Composer({ communityId, canPostEvents }: { communityId: string; canPostEvents: boolean }) {
  const router = useRouter()
  const kinds: Kind[] = canPostEvents ? ['case', 'question', 'poll', 'post', 'event'] : ['case', 'question', 'poll', 'post']
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>('case')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tags, setTags] = useState('')
  const [poll, setPoll] = useState(['', ''])
  const [photos, setPhotos] = useState<string[]>([])
  const [consent, setConsent] = useState(false)
  const [eventAt, setEventAt] = useState('')
  const [eventPlace, setEventPlace] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setUploading(true); setMsg(null)
    try {
      for (const f of Array.from(files).slice(0, 4 - photos.length)) {
        const fd = new FormData()
        fd.append('file', f); fd.append('kind', 'before')
        const res = await fetch('/api/cases/upload-photo', { method: 'POST', body: fd })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.url) { setMsg({ ok: false, text: data.error || 'Could not upload the photo.' }); break }
        setPhotos(p => [...p, data.url].slice(0, 4))
      }
    } finally { setUploading(false) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const res = await fetch(`/api/communities/${communityId}/posts`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind, title, body, photos, consent,
          tags: tags.split(',').map(t => t.trim()).filter(Boolean),
          poll: kind === 'poll' ? poll.map(p => p.trim()).filter(Boolean) : null,
          eventAt: kind === 'event' && eventAt ? new Date(eventAt).toISOString() : null, eventPlace,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, text: data.error || 'Could not post. Please try again.' }); return }
      setTitle(''); setBody(''); setTags(''); setPoll(['', '']); setPhotos([]); setConsent(false); setEventAt(''); setEventPlace('')
      setOpen(false)
      setMsg({ ok: true, text: 'Posted.' })
      router.refresh()
    } catch {
      setMsg({ ok: false, text: 'Network error. Please try again.' })
    } finally { setBusy(false) }
  }

  if (!open) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <button type="button" onClick={() => setOpen(true)} style={{ ...c.card, padding: '14px 16px', textAlign: 'left', fontSize: 15, color: '#475569', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
          Share a case, ask, or start a poll…
        </button>
        {msg && <span role="status" style={{ fontSize: 13, fontWeight: 600, color: msg.ok ? '#166534' : '#991B1B' }}>{msg.text}</span>}
      </div>
    )
  }

  const needsTitle = kind === 'case' || kind === 'question' || kind === 'event'
  return (
    <form onSubmit={submit} style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div role="radiogroup" aria-label="What are you posting?" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {kinds.map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} style={c.chip(kind === k)}>{LABEL[k]}</button>)}
      </div>
      {needsTitle && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>Title
          <input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder={kind === 'event' ? 'e.g. Monthly case night' : 'e.g. Calcified MB2 in 26'} style={c.input} />
        </label>
      )}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>{kind === 'poll' ? 'Question' : 'Details'}
        <textarea required minLength={10} maxLength={3000} value={body} onChange={e => setBody(e.target.value)} placeholder={BODY_HINT[kind]} style={{ ...c.input, minHeight: 100, resize: 'vertical' }} />
      </label>
      {kind === 'poll' && (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <legend style={{ ...c.label, marginBottom: 6 }}>Choices</legend>
          {poll.map((p, i) => (
            <input key={i} aria-label={`Choice ${i + 1}`} maxLength={60} value={p} onChange={e => setPoll(arr => arr.map((x, j) => j === i ? e.target.value : x))} placeholder={`Choice ${i + 1}`} style={c.input} />
          ))}
          {poll.length < 4 && <button type="button" onClick={() => setPoll(p => [...p, ''])} style={{ ...c.btnPlain, alignSelf: 'flex-start' }}>+ Add Choice</button>}
        </fieldset>
      )}
      {kind === 'event' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>Date And Time
            <input required type="datetime-local" value={eventAt} onChange={e => setEventAt(e.target.value)} style={c.input} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>Where
            <input maxLength={120} value={eventPlace} onChange={e => setEventPlace(e.target.value)} placeholder="Clinic address or Zoom" style={c.input} />
          </label>
        </div>
      )}
      {(kind === 'case' || kind === 'question') && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={c.label}>Photos Or X-Rays (Up To 4)</span>
            {photos.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {photos.map(u => (
                  <span key={u} style={{ position: 'relative' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 8 }} />
                    <button type="button" aria-label="Remove photo" onClick={() => setPhotos(p => p.filter(x => x !== u))} style={{ position: 'absolute', top: 2, right: 2, width: 28, height: 28, borderRadius: '50%', border: 0, background: 'rgba(15,25,35,.75)', color: '#fff', cursor: 'pointer' }}>×</button>
                  </span>
                ))}
              </div>
            )}
            {photos.length < 4 && (
              <label style={{ ...c.btnPlain, alignSelf: 'flex-start', minHeight: 40 }}>
                {uploading ? 'Uploading…' : '+ Add Photos'}
                <input type="file" accept="image/*" multiple onChange={e => upload(e.target.files)} style={{ position: 'absolute', left: -9999 }} />
              </label>
            )}
            {photos.length > 0 && (
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13.5, color: '#334155', lineHeight: 1.45 }}>
                <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: '#1877F2' }} />
                The patient agreed to share these for teaching. No face, name or number is visible.
              </label>
            )}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>Tags (Optional, Up To 3)
            <input maxLength={80} value={tags} onChange={e => setTags(e.target.value)} placeholder="e.g. mb2, retreatment, cbct" style={c.input} />
          </label>
        </>
      )}
      {msg && <span role="alert" style={{ fontSize: 13, fontWeight: 600, color: msg.ok ? '#166534' : '#991B1B' }}>{msg.text}</span>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setOpen(false)} style={c.btnPlain}>Cancel</button>
        <button type="submit" disabled={busy || uploading} style={{ ...c.btn, opacity: busy || uploading ? 0.6 : 1 }}>{busy ? 'Posting…' : 'Post'}</button>
      </div>
      <p style={{ margin: 0, ...c.muted }}>Only members see this. No patient names, faces or phone numbers.</p>
    </form>
  )
}
