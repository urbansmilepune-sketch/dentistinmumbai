'use client'

// Post wall on the dentist home. "Case" opens the real case form (photos,
// AI face/name hiding, patient consent). "Question", "Update" and "Poll" go
// straight into the feed. Since 7 Dec 2026 they can carry a topic, up to 4
// photos and (Poll) 2 to 4 choices, the same as the app's New Post.

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Avatar from './Avatar'
import { POST_TOPICS } from '@/lib/postTopics'
import MentionTextarea from '@/components/national/tags/MentionTextarea'
import { liveTagIds, type TaggedPerson } from '@/components/national/tags/useTagSearch'

type Kind = 'case' | 'question' | 'update' | 'poll'

const PLACEHOLDER: Record<Exclude<Kind, 'case'>, string> = {
  question: 'Ask dentists across India, e.g. "Best way to manage a fractured file in a curved MB canal?"',
  update: 'Share an update, a tip, or something you learned this week',
  poll: 'Ask a question for the poll, e.g. "Which bulk-fill composite do you use?"',
}

// Same topics as the app (src/lib/postTopics.ts, without the old Lab Work).
const TOPICS = POST_TOPICS.filter(t => t.slug !== 'lab')

export default function PostComposer({ me, enabled }: { me: { name: string; photo: string | null }; enabled: boolean }) {
  const router = useRouter()
  const [kind, setKind] = useState<Kind>('case')
  const [text, setText] = useState('')
  const [tagged, setTagged] = useState<TaggedPerson[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [topic, setTopic] = useState<string | null>(null)
  const [photos, setPhotos] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  // Button to progress (23 Dec 2026): photo uploads fill the Add Photos chip
  // ("Uploading 2 of 3"); Post shows a spinner, then "Posted" with a tick.
  const [upCount, setUpCount] = useState({ done: 0, total: 0 })
  const [posted, setPosted] = useState(false)
  const [options, setOptions] = useState<string[]>(['', ''])
  const pollOpts = options.map(o => o.trim()).filter(Boolean)

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return
    setUploading(true); setMsg(null)
    const list = Array.from(files).slice(0, 4 - photos.length)
    setUpCount({ done: 0, total: list.length })
    try {
      for (const f of list) {
        const form = new FormData()
        form.append('file', f)
        form.append('kind', 'before')
        const res = await fetch('/api/cases/upload-photo', { method: 'POST', body: form })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.url) { setMsg({ ok: false, text: data?.error || 'Photo upload failed. Please try again.' }); break }
        setPhotos(p => [...p, data.url as string].slice(0, 4))
        setUpCount(c => ({ ...c, done: c.done + 1 }))
      }
    } catch { setMsg({ ok: false, text: 'Photo upload failed. Please try again.' }) }
    finally { setUploading(false) }
  }

  async function submit() {
    if (kind === 'case' || busy) return
    if (kind === 'poll' && pollOpts.length < 2) { setMsg({ ok: false, text: 'A poll needs at least 2 choices.' }); return }
    setBusy(true); setMsg(null)
    try {
      const res = await fetch('/api/network-posts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: kind === 'update' ? 'update' : 'question', body: text,
          topic: topic ?? undefined, photos: photos.length ? photos : undefined,
          poll: kind === 'poll' ? pollOpts : undefined,
          tagged_ids: liveTagIds(text, tagged),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, text: data?.error || 'Could not post. Please try again.' }); return }
      setText(''); setTagged([]); setPhotos([]); setTopic(null); setOptions(['', ''])
      setMsg({ ok: true, text: 'Posted to dentists across India.' })
      setPosted(true); setTimeout(() => setPosted(false), 1800)
      router.refresh()
    } catch {
      setMsg({ ok: false, text: 'Network error. Please try again.' })
    } finally { setBusy(false) }
  }

  const chip = (on: boolean): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '0 14px', borderRadius: 999,
    border: on ? '1px solid #1D4ED8' : '1px solid #CBD5E1', background: on ? '#1D4ED8' : '#fff',
    color: on ? '#fff' : '#0F1923', fontWeight: on ? 700 : 500, fontSize: 13.5, cursor: 'pointer', fontFamily: 'var(--font-body)',
  })

  return (
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#64748B' }}>Post Wall</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="radiogroup" aria-label="What are you posting?">
        {(['case', 'question', 'update', 'poll'] as Kind[]).map(k => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} style={chip(kind === k)} onClick={() => { setKind(k); setMsg(null) }}>
            {k === 'case' ? 'Case' : k === 'question' ? 'Question' : k === 'update' ? 'Update' : 'Poll'}
          </button>
        ))}
      </div>

      {kind === 'case' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <Avatar name={me.name} photo={me.photo} size={42} />
            <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.5 }}>
              Share a case with X-rays and photos and ask for a second opinion. Faces and names on X-rays are hidden for you before it goes live.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12.5, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="#25D366" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z" /></svg>
              On the go? Send the photos to DentistIn on WhatsApp and we file the case for you.
            </span>
            <Link href="/cases/new" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '0 16px', borderRadius: 10, background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
              Post a Case
            </Link>
          </div>
        </div>
      ) : !enabled ? (
        <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>Questions and updates open soon. You can post a case today.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Avatar name={me.name} photo={me.photo} size={42} />
            <label htmlFor="dh-post" style={{ position: 'absolute', left: -9999 }}>{kind === 'question' ? 'Your Question' : 'Your Update'}</label>
            <MentionTextarea
              id="dh-post"
              value={text}
              onChange={setText}
              people={tagged}
              onPeople={setTagged}
              maxLength={2000}
              placeholder={PLACEHOLDER[kind]}
              style={{ flex: 1, minWidth: 0, minHeight: 90, border: '1px solid #E2E8F0', borderRadius: 12, padding: '12px 14px', resize: 'vertical', background: '#F8FAFC', fontSize: 15, fontFamily: 'var(--font-body)', color: '#0F1923' }}
            />
          </div>
          {kind === 'poll' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {options.map((o, i) => (
                <input key={i} value={o} maxLength={60} aria-label={`Choice ${i + 1}`} placeholder={`Choice ${i + 1}`}
                  onChange={e => setOptions(list => list.map((x, j) => (j === i ? e.target.value : x)))}
                  style={{ minHeight: 42, border: '1px solid #E2E8F0', borderRadius: 10, padding: '0 12px', background: '#F8FAFC', fontSize: 15, fontFamily: 'var(--font-body)', color: '#0F1923' }} />
              ))}
              {options.length < 4 && <button type="button" onClick={() => setOptions(l => [...l, ''])} style={{ ...chip(false), alignSelf: 'flex-start' }}>Add a Choice</button>}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }} role="radiogroup" aria-label="Topic">
            <span style={{ fontSize: 12.5, color: '#64748B', marginRight: 2 }}>Topic</span>
            {TOPICS.map(t => (
              <button key={t.slug} type="button" role="radio" aria-checked={topic === t.slug} style={{ ...chip(topic === t.slug), minHeight: 32, fontSize: 12.5 }}
                onClick={() => setTopic(v => (v === t.slug ? null : t.slug))}>{t.label}</button>
            ))}
          </div>
          {photos.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {photos.map(u => (
                <span key={u} style={{ position: 'relative', display: 'inline-block' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail */}
                  <img src={u} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10, display: 'block' }} />
                  <button type="button" aria-label="Remove photo" onClick={() => setPhotos(p => p.filter(x => x !== u))}
                    style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, border: 'none', background: '#0F1923', color: '#fff', cursor: 'pointer', fontSize: 13 }}>×</button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {photos.length < 4 && (
                <label data-motion style={{ ...chip(false), gap: 6, ...(uploading && upCount.total ? { background: `linear-gradient(90deg, #DBEAFE ${Math.round((upCount.done / upCount.total) * 100)}%, #fff ${Math.round((upCount.done / upCount.total) * 100)}%)`, borderColor: '#1D4ED8' } : {}) }}>
                  {uploading ? (upCount.total > 1 ? `Uploading ${Math.min(upCount.done + 1, upCount.total)} of ${upCount.total}` : 'Uploading…') : 'Add Photos'}
                  <input type="file" accept="image/*" multiple disabled={uploading} onChange={e => { addPhotos(e.target.files); e.target.value = '' }} style={{ display: 'none' }} />
                </label>
              )}
              <span style={{ fontSize: 12.5, color: '#64748B' }}>No patient names or phone numbers, please. Use a case for X-rays.</span>
            </span>
            <button type="button" onClick={submit} disabled={busy || uploading || text.trim().length < 10 || (kind === 'poll' && pollOpts.length < 2)}
              data-motion
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 18px', borderRadius: 10, border: 'none', background: posted ? '#0F172A' : '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: !busy && !posted && (uploading || text.trim().length < 10 || (kind === 'poll' && pollOpts.length < 2)) ? 0.55 : 1, fontFamily: 'var(--font-body)', transition: 'background-color .25s' }}>
              {busy && <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: '50%', border: '2.5px solid rgba(255,255,255,.35)', borderTopColor: '#fff', boxSizing: 'border-box', animation: 'dn-spin .8s linear infinite' }} />}
              {busy ? 'Posting…' : posted ? '✓ Posted' : 'Post'}
            </button>
          </div>
        </div>
      )}
      {msg && <div role="status" style={{ fontSize: 13, fontWeight: 600, color: msg.ok ? '#166534' : '#991B1B' }}>{msg.text}</div>}
    </section>
  )
}
