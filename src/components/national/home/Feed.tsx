'use client'

// Community feed on the dentist home: cases and Question / Update posts,
// newest first, with Following / All India / my-specialty tabs. Case cards
// open the case page (likes, helpful marks and replies live there). Posts
// can be answered inline; the author can delete their own.
//
// First cases (27 Nov 2026): a new dentist's first case carries a "First
// case" badge and one-tap replies, and sits on top of the feed for 2 days
// for dentists in the same city or specialty (in every tab but the
// specialty one, where it still has to match). Cases still in admin review
// show an "In review" label.

import ProtectedPhoto from '@/components/national/ProtectedPhoto'
import { useMemo, useState } from 'react'
import { useGlide } from '@/components/motion/useGlide'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Avatar from './Avatar'
import SayThanks from '@/components/national/SayThanks'
import ItemTile from '@/components/national/recommend/ItemTile'
import ProductPicker, { type PickedProduct } from '@/components/national/recommend/ProductPicker'
import type { FeedItem, HomeEvent } from '@/lib/dentistHome'
import MentionTextarea from '@/components/national/tags/MentionTextarea'
import MentionText from '@/components/national/tags/MentionText'
import TaggedBar from '@/components/national/tags/TaggedBar'
import { liveTagIds, type TaggedPerson } from '@/components/national/tags/useTagSearch'

interface Props {
  items: FeedItem[]
  meId: string
  followingIds: string[]
  specialty: { slug: string; label: string } | null
  event: HomeEvent | null
  cityName: string | null
}

// Topic tabs (7 Dec 2026), the same as the app's Home: Cases, Digital
// Dentistry, Materials and Trending Topics.
type Tab = 'following' | 'all' | 'specialty' | 'cases' | 'digital' | 'product' | 'trending'

/** Liked and replied to in the last 14 days, most first (same rule as the app). */
function trendingOf(items: FeedItem[]): FeedItem[] {
  const since = Date.now() - 14 * 86400e3
  const score = (it: FeedItem) => it.type === 'case' ? it.likes + it.replies * 2 : it.type === 'post' ? (it.likes ?? 0) + it.replyCount * 2 : 0
  return items.filter(it => Date.parse(it.createdAt) >= since && score(it) > 0).sort((a, b) => score(b) - score(a)).slice(0, 20)
}

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }
// Small text buttons under your own reply (Edit, Delete).
const textBtn = (color: string, fontWeight: number): React.CSSProperties => ({ background: 'none', border: 'none', padding: 0, minHeight: 28, cursor: 'pointer', color, fontWeight, fontSize: 12.5, fontFamily: 'var(--font-body)' })
const act: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px', borderRadius: 8, border: '1px solid #E2E8F0', background: '#fff', fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer', textDecoration: 'none', fontFamily: 'var(--font-body)' }

export default function Feed({ items, meId, followingIds, specialty, event, cityName }: Props) {
  const following = useMemo(() => new Set([...followingIds, meId]), [followingIds, meId])
  const [tab, setTab] = useState<Tab>(followingIds.length ? 'following' : 'all')
  const { listRef: glideRef, glideStyle, ready: glideReady } = useGlide(tab)

  const shown = tab === 'trending' ? trendingOf(items) : items.filter(it => {
    if (tab === 'following') return following.has(it.author.id) || (it.type === 'case' && it.pinned)
    if (tab === 'specialty') return it.type === 'case' && specialty && it.specialty === specialty.slug
    if (tab === 'cases') return it.type === 'case' || (it.type === 'post' && it.topic === 'case')
    if (tab === 'digital') return it.type === 'post' && (it.topic === 'digital' || it.topic === 'lab')
    if (tab === 'product') return (it.type === 'post' && (it.topic === 'product' || !!it.productCategoryLabel)) || (it.type === 'rec' && it.itemKind === 'product')
    return true
  })

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'following', label: 'Following' },
    { key: 'all', label: 'All India' },
    ...(specialty ? [{ key: 'specialty' as Tab, label: specialty.label }] : []),
    { key: 'cases', label: 'Cases' },
    { key: 'digital', label: 'Digital Dentistry' },
    { key: 'product', label: 'Materials' },
    { key: 'trending', label: 'Trending Topics' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Tab glide (23 Dec 2026): one pill slides to the chosen tab. */}
      <div ref={glideRef} role="tablist" style={{ position: 'relative', display: 'flex', gap: 4, padding: '6px 0', borderBottom: '1px solid #E2E8F0', overflowX: 'auto' }}>
        <span data-motion aria-hidden="true" style={{ ...glideStyle, top: 6, bottom: 6, borderRadius: 999, background: '#E7F0FE' }} />
        {tabs.map(t => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            style={{ position: 'relative', border: 'none', borderRadius: 999, background: !glideReady && tab === t.key ? '#E7F0FE' : 'transparent', padding: '9px 14px', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer', fontFamily: 'var(--font-body)', color: tab === t.key ? '#1D4ED8' : '#64748B', transition: 'color .2s' }}>
            {t.label}
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <div style={{ ...card, borderStyle: 'dashed', alignItems: 'center', textAlign: 'center', padding: 28 }}>
          <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
            {tab === 'following'
              ? 'Nothing here yet. Follow dentists from their cases or from the suggestions, and their new posts show up here.'
              : tab === 'trending' ? 'Nothing trending yet this week.'
              : tab === 'digital' ? 'Scanners, CAD/CAM, 3D printing, digital workflows: ask or share using the Digital Dentistry topic.'
              : tab === 'product' ? 'Ask colleagues which material or equipment to buy, or recommend what you use.'
              : 'No posts yet. Be the first to share a case.'}
          </p>
          {tab === 'following' && <button type="button" style={act} onClick={() => setTab('all')}>All of India</button>}
        </div>
      )}

      {shown.map((it, i) => (
        <div key={`${it.type}-${it.id}`} style={{ display: 'contents' }}>
          {it.type === 'case' ? <CaseCard it={it} meId={meId} /> : it.type === 'rec' ? <RecCard it={it} /> : <PostCard it={it} meId={meId} />}
          {i === 1 && event && <EventCard event={event} cityName={cityName} />}
        </div>
      ))}
      {shown.length > 0 && shown.length < 2 && event && <EventCard event={event} cityName={cityName} />}

      <Link href="/cases" style={{ ...act, justifyContent: 'center', minHeight: 44 }}>Browse the Full Case Library</Link>
    </div>
  )
}

function Who({ a, when, pill }: { a: FeedItem['author']; when: string; pill?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      <Link href={`/professional/${a.slug}`} aria-label={a.name} style={{ display: 'inline-flex' }}><Avatar name={a.name} photo={a.photo} size={40} /></Link>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link href={`/professional/${a.slug}`} style={{ fontSize: 14.5, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{a.name}</Link>
        <div style={{ fontSize: 12.5, color: '#64748B' }}>{when}</div>
      </div>
      {pill}
    </div>
  )
}

const QUICK_REPLIES = ['Nice result 👏', 'Which material did you use?', 'How many visits did it take?']
// Welcome replies under a dentist's first ever post (6 Dec 2026).
const POST_WELCOMES = ['Welcome to DentistIn 👋', 'Great to have you here!', 'Welcome! Happy to help anytime']

function CaseCard({ it, meId }: { it: Extract<FeedItem, { type: 'case' }>; meId: string }) {
  const mine = it.author.id === meId
  const firstName = it.author.name.replace(/^Dr\.?\s+/i, '').split(' ')[0] || it.author.name
  return (
    <article style={it.pinned ? { ...card, borderColor: '#FDE68A', boxShadow: '0 0 0 3px #FEF3C7' } : card}>
      <Who a={it.author} when={ago(it.createdAt)} pill={(it.specialtyLabel || it.firstCase || it.inReview) && (
        <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {it.firstCase && <span style={{ fontSize: 11.5, fontWeight: 800, padding: '3px 9px', borderRadius: 999, background: '#FEF3C7', color: '#78350F', whiteSpace: 'nowrap' }}>First Case</span>}
          {it.inReview && <span title="Shown to dentists only until our team checks it" style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#F1F5F9', color: '#475569', whiteSpace: 'nowrap' }}>In Review</span>}
          {it.specialtyLabel && <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: it.specialtyBg, color: it.specialtyColor, whiteSpace: 'nowrap' }}>{it.specialtyLabel}</span>}
        </span>
      )} />
      <Link href={it.href} style={{ textDecoration: 'none', color: '#0F1923', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 16.5, lineHeight: 1.35 }}>{it.title}</h3>
        {it.summary && <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.55 }}>{it.summary}</p>}
        {it.photos.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(2, it.photos.length)}, minmax(0, 1fr))`, gap: 6 }}>
            {it.photos.map((src, i) => (
              <div key={src} style={{ position: 'relative', aspectRatio: '4 / 3', borderRadius: 10, overflow: 'hidden', background: '#1E293B' }}>
                <ProtectedPhoto src={src} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                {it.hasVideo && i === 0 && <span style={{ position: 'absolute', left: 8, bottom: 8, background: '#0F172A', color: '#fff', fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999 }}>▶ Video</span>}
              </div>
            ))}
          </div>
        )}
      </Link>
      <div style={{ display: 'flex', gap: 14, fontSize: 12.5, color: '#64748B', flexWrap: 'wrap' }}>
        <span style={{ color: it.replies ? '#64748B' : '#B45309', fontWeight: it.replies ? 400 : 700 }}>{it.replies ? `${it.replies} repl${it.replies === 1 ? 'y' : 'ies'}` : 'Needs an Answer'}</span>
        {it.likes > 0 && <span>{it.likes} like{it.likes === 1 ? '' : 's'}</span>}
        {it.hasFollowup && <span style={{ color: '#166534', fontWeight: 700 }}>Has follow-up</span>}
      </div>
      {it.firstCase && !mine && it.replies < 3
        ? <QuickReplies caseId={it.id} href={it.href} firstName={firstName} />
        : (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
            <Link href={it.href} style={act}>{it.replies ? 'Read and Reply' : 'Answer this case'}</Link>
          </div>
        )}
    </article>
  )
}

// One-tap replies under a new dentist's first case, so they get a reaction
// fast. Posts a normal reply on the case (verified dentists only, same rule
// as the case page).
function QuickReplies({ caseId, href, firstName }: { caseId: string; href: string; firstName: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')

  async function send(text: string) {
    if (busy) return
    setBusy(text); setErr('')
    try {
      const res = await fetch(`/api/cases/${caseId}/comments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text, kind: text.endsWith('?') ? 'question' : 'comment' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not send. Please try again.'); return }
      setSent(true)
      router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(null) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
      {sent ? (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13.5, color: '#166534', fontWeight: 600 }}>
          Sent. Thanks for welcoming Dr. {firstName}.
          <Link href={href} style={{ ...act, color: '#1D4ED8' }}>Case</Link>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, color: '#475569' }}>Dr. {firstName} just posted their first case. Say something:</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {QUICK_REPLIES.map(q => (
              <button key={q} type="button" onClick={() => send(q)} disabled={!!busy}
                style={{ ...act, borderRadius: 999, borderColor: '#CBD5E1', opacity: busy && busy !== q ? 0.55 : 1, cursor: busy ? 'wait' : 'pointer' }}>
                {busy === q ? 'Sending…' : q}
              </button>
            ))}
            <Link href={href} style={{ ...act, borderRadius: 999, color: '#1D4ED8' }}>Write a Reply</Link>
          </div>
        </>
      )}
      {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
    </div>
  )
}

export function PostCard({ it, meId, startOpen = false }: { it: Extract<FeedItem, { type: 'post' }>; meId: string; startOpen?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  const [reply, setReply] = useState('')
  const [tagged, setTagged] = useState<TaggedPerson[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [gone, setGone] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [product, setProduct] = useState<PickedProduct | null>(null)
  // Edit or delete your own reply (7 Dec 2026). Local changes show at once;
  // router.refresh() brings the server's copy.
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [confirmReply, setConfirmReply] = useState<string | null>(null)
  const mine = it.author.id === meId
  const replies = it.replies.filter(r => !removed.has(r.id))

  async function send() { await sendText(reply) }

  async function sendText(text: string) {
    if (busy || text.trim().length < 2) return
    setBusy(true); setErr('')
    try {
      const res = await fetch(`/api/network-posts/${it.id}/replies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text, productId: product?.id, tagged_ids: liveTagIds(text, tagged) }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not reply. Please try again.'); return }
      setReply(''); setTagged([]); setProduct(null)
      router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function saveReply() {
    if (!editing || busy || editing.text.trim().length < 2) return
    setBusy(true); setErr('')
    try {
      const res = await fetch(`/api/network-post-replies/${editing.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: editing.text }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not save. Please try again.'); return }
      setEdits(e => ({ ...e, [editing.id]: data.body }))
      setEditing(null)
      router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function removeReply(id: string) {
    setBusy(true); setErr(''); setConfirmReply(null)
    try {
      const res = await fetch(`/api/network-post-replies/${id}`, { method: 'DELETE' })
      if (!res.ok) { setErr('Could not delete. Please try again.'); return }
      setRemoved(prev => new Set(prev).add(id))
      router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  async function remove() {
    setBusy(true); setErr('')
    try {
      const res = await fetch(`/api/network-posts/${it.id}`, { method: 'DELETE' })
      if (!res.ok) { setErr('Could not delete. Please try again.'); return }
      setGone(true)
      if (startOpen) router.push('/')
      else router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  if (gone) return null
  const isQ = it.kind === 'question'
  return (
    <article style={card}>
      <Who a={it.author} when={ago(it.createdAt)} pill={
        it.firstPost ? <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#FEF3C7', color: '#78350F' }}>👋 First Post</span> :
        <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: it.productCategory ? '#EAF6FF' : isQ ? '#EFF6FF' : '#F1F5F9', color: it.productCategory ? '#1877F2' : isQ ? '#1E3A8A' : '#334155' }}>{it.productCategory ? `Which product? · ${it.productCategoryLabel}` : [it.topicLabel, it.poll ? 'Poll' : isQ ? 'Question' : 'Update'].filter(Boolean).join(' · ')}</span>
      } />
      <p style={{ margin: 0, fontSize: 15, color: '#0F1923', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><MentionText text={it.body} people={it.tags} /></p>
      {it.tags && it.tags.length > 0 && <TaggedBar tags={it.tags} meId={meId} byName={it.author.name} what="post" />}
      {(it.photos || []).length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: it.photos.length === 1 ? '1fr' : '1fr 1fr', gap: 6 }}>
          {it.photos.map((u, i) => (
            // Full size opens the copy with the dentistIN mark (9 Dec 2026).
            <a key={u} href={`/api/photo-mark?src=post:${it.id}:${i}`} target="_blank" rel="noreferrer"><ProtectedPhoto src={u} alt="" loading="lazy" style={{ width: '100%', aspectRatio: it.photos.length === 1 ? '16 / 10' : '1', objectFit: 'cover', borderRadius: 10, display: 'block' }} /></a>
          ))}
        </div>
      )}
      {it.poll && <PostPoll postId={it.id} options={it.poll} />}

      {replies.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(open ? replies : replies.slice(-2)).map(r => (
            <div key={r.id} style={{ display: 'flex', gap: 10, background: '#F8FAFC', borderRadius: 10, padding: '10px 12px' }}>
              <Avatar name={r.author.name} photo={r.author.photo} size={28} />
              <div style={{ minWidth: 0 }}>
                <Link href={`/professional/${r.author.slug}`} style={{ fontSize: 13, fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{r.author.name}</Link>
                <span style={{ fontSize: 12, color: '#64748B' }}> · {ago(r.createdAt)}{r.edited || edits[r.id] !== undefined ? ' · Edited' : ''}</span>
                {editing?.id === r.id ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                    <label htmlFor={`er-${r.id}`} style={{ position: 'absolute', left: -9999 }}>Edit your reply</label>
                    <textarea id={`er-${r.id}`} value={editing.text} maxLength={1000} autoFocus onChange={e => setEditing({ id: r.id, text: e.target.value })}
                      style={{ minHeight: 60, border: '1px solid #1D4ED8', borderRadius: 10, padding: '8px 10px', resize: 'vertical', fontSize: 14, fontFamily: 'var(--font-body)', background: '#fff', color: '#0F1923' }} />
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button type="button" style={act} onClick={() => setEditing(null)}>Cancel</button>
                      <button type="button" disabled={busy || editing.text.trim().length < 2} onClick={saveReply}
                        style={{ ...act, background: '#1D4ED8', borderColor: '#1D4ED8', color: '#fff', opacity: busy || editing.text.trim().length < 2 ? 0.55 : 1 }}>Save</button>
                    </div>
                  </div>
                ) : (
                  <p style={{ margin: '2px 0 0', fontSize: 13.5, color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{edits[r.id] ?? <MentionText text={r.body} people={r.mentions} />}</p>
                )}
                {r.author.id === meId && editing?.id !== r.id && (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 2, fontSize: 12.5 }}>
                    {confirmReply === r.id ? (
                      <>
                        <span style={{ color: '#991B1B', fontWeight: 600 }}>Delete this reply?</span>
                        <button type="button" disabled={busy} onClick={() => removeReply(r.id)} style={textBtn('#991B1B', 700)}>Delete</button>
                        <button type="button" onClick={() => setConfirmReply(null)} style={textBtn('#64748B', 600)}>Keep</button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => setEditing({ id: r.id, text: edits[r.id] ?? r.body })} style={textBtn('#64748B', 600)}>Edit</button>
                        <button type="button" onClick={() => setConfirmReply(r.id)} style={textBtn('#94A3B8', 600)}>Delete</button>
                      </>
                    )}
                  </div>
                )}
                {r.author.id !== meId && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 2 }}>
                    <SayThanks replyId={r.id} toName={r.author.name} initialThanked={!!r.thanked} compact />
                  </div>
                )}
                {r.product && (
                  <Link href={`/products/${r.product.id}`} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, padding: 8, border: '1px solid #E2E8F0', borderRadius: 10, background: '#fff', textDecoration: 'none', color: '#0F1923' }}>
                    <ItemTile kind="product" size={32} />
                    <span style={{ minWidth: 0, fontSize: 13.5 }}><b>{r.product.name}</b>{r.product.brand ? <span style={{ color: '#64748B' }}> · {r.product.brand}</span> : null}</span>
                  </Link>
                )}
              </div>
            </div>
          ))}
          {!open && replies.length > 2 && (
            <button type="button" onClick={() => setOpen(true)} style={{ ...act, border: 'none', padding: 0, minHeight: 28, color: '#1D4ED8' }}>See all {replies.length} replies</button>
          )}
        </div>
      )}

      {it.firstPost && !mine && it.replyCount < 3 && !open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '10px 12px' }}>
          <span style={{ fontSize: 13, color: '#78350F' }}>{it.author.name} just posted for the first time. Be the one who welcomes them:</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {POST_WELCOMES.map(q => (
              <button key={q} type="button" disabled={busy} onClick={() => sendText(q)} style={{ ...act, borderRadius: 999, borderColor: '#FCD34D', background: '#fff' }}>{q}</button>
            ))}
            <button type="button" onClick={() => setOpen(true)} style={{ ...act, borderRadius: 999, color: '#1D4ED8' }}>Write a Reply</button>
          </div>
        </div>
      )}
      {open && it.productCategory && <ProductPicker category={it.productCategory} value={product} onChange={setProduct} />}
      {open && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <label htmlFor={`r-${it.id}`} style={{ position: 'absolute', left: -9999 }}>Your Reply</label>
          <MentionTextarea id={`r-${it.id}`} value={reply} onChange={setReply} people={tagged} onPeople={setTagged} maxLength={1000} placeholder={isQ ? 'Share Your Answer (type @ to tag a colleague)' : 'Write a Reply (type @ to tag a colleague)'}
            style={{ flex: 1, minWidth: 0, minHeight: 60, border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 12px', resize: 'vertical', fontSize: 14, fontFamily: 'var(--font-body)', background: '#F8FAFC', color: '#0F1923' }} />
          <button type="button" onClick={send} disabled={busy || reply.trim().length < 2}
            style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: busy || reply.trim().length < 2 ? 0.55 : 1, fontFamily: 'var(--font-body)' }}>
            Reply
          </button>
        </div>
      )}
      {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #E2E8F0', paddingTop: 10, alignItems: 'center' }}>
        <button type="button" style={act} onClick={() => setOpen(o => !o)}>{open ? 'Close' : isQ ? 'Answer' : 'Reply'}{it.replyCount ? ` · ${it.replyCount}` : ''}</button>
        {!startOpen && <Link href={`/posts/${it.id}`} style={act}>Open</Link>}
        {mine && !confirmDelete && <button type="button" style={{ ...act, marginLeft: 'auto' }} onClick={() => setConfirmDelete(true)}>Delete</button>}
        {mine && confirmDelete && (
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13, color: '#334155' }}>
            Delete this post?
            <button type="button" style={{ ...act, borderColor: '#FECACA', color: '#991B1B' }} disabled={busy} onClick={remove}>Delete</button>
            <button type="button" style={act} onClick={() => setConfirmDelete(false)}>Keep</button>
          </span>
        )}
      </div>
    </article>
  )
}

// "Dr X recommends a course" (dentist recommendations, 3 Dec 2026).
function RecCard({ it }: { it: Extract<FeedItem, { type: 'rec' }> }) {
  const what = it.itemKind === 'consultant' ? 'a consultant' : it.itemKind === 'course' ? 'a course' : it.itemKind === 'product' ? 'a product' : 'an event'
  return (
    <article style={card}>
      <Who a={it.author} when={`${ago(it.createdAt)} · recommends ${what}`} />
      <Link href={it.itemHref} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 10, border: '1px solid #E2E8F0', borderRadius: 10, background: '#F8FAFC', textDecoration: 'none', color: '#0F1923' }}>
        <ItemTile kind={it.itemKind} />
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 700, fontSize: 14.5 }}>{it.itemTitle}</span>
          <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{it.itemSub}</span>
        </span>
      </Link>
      <p style={{ margin: 0, fontSize: 14.5, color: '#0F1923', lineHeight: 1.55, overflowWrap: 'anywhere' }}>&ldquo;{it.reason}&rdquo;</p>
      <div style={{ fontSize: 12.5, color: '#64748B' }}>{it.detail}</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
        <Link href={it.itemHref} style={act}>{it.itemKind === 'consultant' ? 'Their Profile' : 'Details'}</Link>
        <Link href={`/professional/${it.author.slug}`} style={act}>Their Profile</Link>
      </div>
    </article>
  )
}

function EventCard({ event, cityName }: { event: HomeEvent; cityName: string | null }) {
  const d = new Date(event.date + 'T00:00:00')
  return (
    <article style={card}>
      <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#64748B' }}>
        {cityName && event.place === cityName ? `Coming up in ${cityName}` : 'Coming Up'}
      </div>
      <Link href="/events" style={{ display: 'flex', gap: 14, alignItems: 'center', textDecoration: 'none', color: '#0F1923' }}>
        <div style={{ width: 56, flex: 'none', borderRadius: 10, border: '1px solid #E2E8F0', textAlign: 'center', padding: '6px 0' }}>
          <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 20, lineHeight: 1 }}>{d.getDate()}</div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#DC2626', textTransform: 'uppercase' }}>{d.toLocaleDateString('en-IN', { month: 'short' })}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 15 }}>{event.title}</div>
          <div style={{ fontSize: 13, color: '#64748B' }}>{event.kindLabel} · {event.place}</div>
        </div>
      </Link>
      <div style={{ display: 'flex', gap: 6, borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
        <Link href="/events" style={act}>Details</Link>
        <Link href="/events" style={act}>All Events</Link>
      </div>
    </article>
  )
}

// A poll on a post (App Home v2, 3 Dec 2026). Counts show after voting.
function PostPoll({ postId, options }: { postId: string; options: string[] }) {
  const [vote, setVote] = useState<number | null>(null)
  const [counts, setCounts] = useState<number[] | null>(null)
  const [err, setErr] = useState('')
  async function pick(i: number) {
    setErr('')
    try {
      const res = await fetch(`/api/network-posts/${postId}/vote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ option: i }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j.error || 'Could not vote. Please try again.'); return }
      setVote(j.myVote); setCounts((j.counts || []).slice(0, options.length))
    } catch { setErr('Network error. Please try again.') }
  }
  const total = (counts || []).reduce((a, b) => a + b, 0)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      {options.map((o, i) => {
        const pct = counts && total ? Math.round((counts[i] / total) * 100) : 0
        return (
          <button key={i} type="button" onClick={() => pick(i)} style={{ position: 'relative', overflow: 'hidden', textAlign: 'left', minHeight: 42, borderRadius: 21, border: `1.5px solid ${vote === i ? '#1877F2' : '#CBD5E1'}`, background: '#fff', padding: '0 16px', fontSize: 14, fontWeight: vote === i ? 700 : 500, color: '#0F1923', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontFamily: 'inherit' }}>
            {counts && <span aria-hidden style={{ position: 'absolute', inset: 0, width: `${pct}%`, background: '#E6F4F1' }} />}
            <span style={{ position: 'relative' }}>{o}</span>
            {counts && <span style={{ position: 'relative', fontWeight: 700, color: '#334155' }}>{pct}%</span>}
          </button>
        )
      })}
      <span style={{ fontSize: 12.5, color: '#64748B' }}>{counts ? `${total} ${total === 1 ? 'vote' : 'votes'}` : 'Tap your answer to see results'}</span>
      {err && <span style={{ fontSize: 13, color: '#B91C1C' }}>{err}</span>}
    </div>
  )
}
