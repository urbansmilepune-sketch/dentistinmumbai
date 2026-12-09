'use client'

// Discussion on /cases/[id]. Every signed-in dentist sees it. Since 30 Nov
// 2026 it reads like a conversation: each reply shows the dentist's photo,
// verified tick, specialty, clinic and city; anyone can answer a reply
// (one level deep); the case author's answers are highlighted; and an
// alert link like /cases/<slug>#reply-<id> opens straight at that reply.
// Replies are still typed (suggestion / question / comment) and can be
// marked helpful by any dentist except their author.

import { useEffect, useMemo, useRef, useState } from 'react'
import Avatar from '@/components/national/home/Avatar'
import { alertWhen } from '@/components/national/AlertLine'
import { cleanName, drName } from '@/lib/dentistName'
import { STUDENT_TAG_STYLE } from '@/lib/student'
import ContentMenu from '@/components/national/ContentMenu'
import SayThanks from '@/components/national/SayThanks'
import MentionTextarea from '@/components/national/tags/MentionTextarea'
import MentionText, { type Mention } from '@/components/national/tags/MentionText'
import { liveTagIds, type TaggedPerson } from '@/components/national/tags/useTagSearch'

export interface CaseComment {
  id: string
  content: string
  created_at: string
  dentist_id: string
  /** Set when the author edited it (7 Dec 2026): shows "Edited". */
  edited_at?: string | null
  parent_id?: string | null
  kind?: string | null
  helpful_count?: number
  viewer_marked?: boolean
  /** Say Thanks (6 Dec 2026): the viewer already thanked this reply. */
  viewer_thanked?: boolean
  asker_marked?: boolean
  /** @mentioned colleagues (Tag Colleagues, 9 Dec 2026). */
  mentions?: Mention[]
  dentist?: {
    name: string
    slug: string
    city: string | null
    is_verified: boolean | null
    photo: string | null
    /** "Prosthodontist · Smile Studio · Pune" */
    line: string
    /** Dental student: plain name and a Student tag. */
    student?: boolean
  } | null
}

interface Viewer {
  id: string
  is_verified: boolean
  /** Dental students can reply without a checked registration. */
  student?: boolean
  name?: string
  slug?: string
  photo?: string | null
  line?: string
}

interface Props {
  caseId: string
  caseAuthorId: string
  caseAuthorName: string
  initialComments: CaseComment[]
  /** undefined if the visitor isn't signed in. */
  currentDentist?: Viewer
  discussionEnabled: boolean
  /** Private messages are on: show "Message privately" under other dentists' replies. */
  messagesOn?: boolean
}

type Tab = 'helpful' | 'suggestion' | 'question' | 'all'

const KIND_STYLE: Record<string, { label: string; bg: string; color: string }> = {
  suggestion: { label: 'Suggestion', bg: '#EFF6FF', color: '#1D4ED8' },
  question:   { label: 'Question',   bg: '#FEF3C7', color: '#92400E' },
  comment:    { label: 'Comment',    bg: '#F1F5F9', color: '#334155' },
}

const SHOW_KIDS = 2

export default function Comments({ caseId, caseAuthorId, caseAuthorName, initialComments, currentDentist, discussionEnabled, messagesOn }: Props) {
  const [comments, setComments] = useState<CaseComment[]>(initialComments)
  const [tab, setTab] = useState<Tab>('helpful')
  const [content, setContent] = useState('')
  const [tagged, setTagged] = useState<TaggedPerson[]>([])
  const [replyTagged, setReplyTagged] = useState<TaggedPerson[]>([])
  const [kind, setKind] = useState<'suggestion' | 'question' | 'comment'>('suggestion')
  const [posting, setPosting] = useState(false)
  const [err, setErr] = useState('')
  // Inline "answer this reply" box: which top reply it sits under, and who.
  const [replyTo, setReplyTo] = useState<{ topId: string; id: string; name: string } | null>(null)
  const [replyText, setReplyText] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [flash, setFlash] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  // Editing your own reply in place (7 Dec 2026).
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const replyBox = useRef<HTMLTextAreaElement>(null)

  const canPost = !!(currentDentist?.is_verified || currentDentist?.student) && discussionEnabled
  const byId = useMemo(() => new Map(comments.map(c => [c.id, c])), [comments])
  // Top replies, and the answers under each (oldest first). An answer whose
  // parent was deleted shows as a top reply.
  const { tops, kids } = useMemo(() => {
    const kids = new Map<string, CaseComment[]>()
    const tops: CaseComment[] = []
    for (const c of comments) {
      if (c.parent_id && byId.has(c.parent_id)) kids.set(c.parent_id, [...(kids.get(c.parent_id) || []), c])
      else tops.push(c)
    }
    for (const list of kids.values()) list.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    return { tops, kids }
  }, [comments, byId])

  const shown = useMemo(() => {
    const list = tops.slice()
    if (tab === 'suggestion' || tab === 'question') return list.filter(c => (c.kind || 'comment') === tab)
    if (tab === 'helpful') {
      return list.sort((a, b) =>
        (Number(!!b.asker_marked) - Number(!!a.asker_marked)) ||
        ((b.helpful_count || 0) - (a.helpful_count || 0)) ||
        ((kids.get(b.id)?.length || 0) - (kids.get(a.id)?.length || 0)) ||
        (Date.parse(a.created_at) - Date.parse(b.created_at)))
    }
    return list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  }, [tops, kids, tab])

  // Alert links end in #reply-<id>: open that thread, scroll to the reply,
  // light it up, and have the reply box ready.
  useEffect(() => {
    const go = () => {
      const m = /^#reply-([0-9a-f-]{36})$/i.exec(window.location.hash)
      const target = m ? byId.get(m[1]) : null
      if (!target) return
      const topId = target.parent_id && byId.has(target.parent_id) ? target.parent_id : target.id
      setTab('all')
      setOpen(prev => new Set(prev).add(topId))
      setFlash(target.id)
      if (canPost && target.dentist_id !== currentDentist?.id) {
        setReplyTo({ topId, id: target.id, name: target.dentist?.student ? cleanName(target.dentist?.name) : drName(target.dentist?.name) })
      }
      setTimeout(() => document.getElementById(`reply-${target.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
      setTimeout(() => setFlash(null), 4000)
    }
    go()
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
    // Only on first load and on hash changes, not on every new reply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { if (replyTo) replyBox.current?.focus({ preventScroll: true }) }, [replyTo])

  function mine(row: any): CaseComment {
    return {
      ...row, helpful_count: 0, parent_id: row.parent_id ?? null,
      dentist: {
        name: currentDentist?.name || 'You', slug: currentDentist?.slug || '', city: null,
        is_verified: currentDentist?.is_verified ?? null, photo: currentDentist?.photo || null, line: currentDentist?.line || '',
        student: !!currentDentist?.student,
      },
    }
  }

  async function post(body: { content: string; kind: string; parent_id?: string }, people: TaggedPerson[] = []): Promise<CaseComment | null> {
    setPosting(true); setErr('')
    try {
      const ids = liveTagIds(body.content, people)
      const res = await fetch(`/api/cases/${caseId}/comments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, tagged_ids: ids }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) { setErr(data?.error || 'Could not post'); return null }
      const mentions = people.filter(p => ids.includes(p.id) && p.slug).map(p => ({ id: p.id, name: p.name, slug: p.slug! }))
      const row = mine({ ...data.comment, kind: data.comment.kind || body.kind, mentions })
      setComments(prev => [...prev, row])
      return row
    } catch { setErr('Network error'); return null }
    finally { setPosting(false) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    const row = await post({ content, kind }, tagged)
    if (row) { setContent(''); setTagged([]); setTab('all') }
  }

  async function submitReply(e: React.FormEvent) {
    e.preventDefault()
    if (!replyTo || !replyText.trim()) return
    const row = await post({ content: replyText, kind: 'comment', parent_id: replyTo.id }, replyTagged)
    if (row) {
      setOpen(prev => new Set(prev).add(replyTo.topId))
      setReplyTo(null); setReplyText(''); setReplyTagged([])
    }
  }

  // One request per reply at a time, so a quick double tap can't send two
  // marks at once. The button flips straight away and settles on the
  // server's answer.
  const [busy, setBusy] = useState<Set<string>>(new Set())
  async function toggleHelpful(id: string) {
    if (busy.has(id)) return
    setErr('')
    setBusy(prev => new Set(prev).add(id))
    const before = comments.find(c => c.id === id)
    const flip = (marked: boolean, count: number) => setComments(prev => prev.map(c => c.id === id ? {
      ...c, viewer_marked: marked, helpful_count: count,
      asker_marked: currentDentist?.id === caseAuthorId ? marked : c.asker_marked,
    } : c))
    if (before) flip(!before.viewer_marked, Math.max(0, (before.helpful_count || 0) + (before.viewer_marked ? -1 : 1)))
    try {
      const res = await fetch(`/api/case-comments/${id}/helpful`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        if (before) flip(!!before.viewer_marked, before.helpful_count || 0)
        setErr(data?.error || 'Could not save, please try again')
      } else {
        flip(!!data.marked, data.count ?? 0)
      }
    } catch {
      if (before) flip(!!before.viewer_marked, before.helpful_count || 0)
      setErr('Network error, please try again')
    } finally {
      setBusy(prev => { const n = new Set(prev); n.delete(id); return n })
    }
  }

  // Blocked a dentist from the "…" menu: their replies disappear here.
  function hideAuthor(authorId: string) {
    setComments(prev => {
      const gone = new Set(prev.filter(c => c.dentist_id === authorId).map(c => c.id))
      return prev.filter(c => !gone.has(c.id)).map(c => (c.parent_id && gone.has(c.parent_id) ? { ...c, parent_id: null } : c))
    })
  }

  async function saveEdit() {
    if (!editing || !editing.text.trim() || saving) return
    setSaving(true); setErr('')
    try {
      const res = await fetch(`/api/case-comments/${editing.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: editing.text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) { setErr(data?.error || 'Could not save'); return }
      const id = editing.id
      setComments(prev => prev.map(c => c.id === id ? { ...c, content: data.content, edited_at: data.edited_at || c.edited_at || null } : c))
      setEditing(null)
    } catch { setErr('Network error') }
    finally { setSaving(false) }
  }

  async function remove(id: string) {
    setConfirmDel(null)
    const res = await fetch(`/api/case-comments/${id}`, { method: 'DELETE' })
    if (!res.ok) { setErr('Could not delete'); return }
    // Answers under a deleted reply stay and move up to the main list.
    setComments(prev => prev.filter(c => c.id !== id).map(c => c.parent_id === id ? { ...c, parent_id: null } : c))
  }

  const chip = (active: boolean): React.CSSProperties => ({
    minHeight: 38, padding: '0 14px', borderRadius: 999, fontSize: 13, fontWeight: active ? 700 : 500, cursor: 'pointer', flex: 'none',
    background: active ? '#0F1923' : '#fff', color: active ? '#fff' : '#0F1923', border: active ? '1px solid #0F1923' : '1px solid #CBD5E1', fontFamily: 'var(--font-body)',
  })
  const act: React.CSSProperties = { background: 'none', border: 'none', padding: '0 2px', minHeight: 32, fontSize: 12.5, fontWeight: 700, color: '#64748B', cursor: 'pointer', fontFamily: 'var(--font-body)' }

  // A plain function, not a component, so rows aren't remounted on each keystroke.
  function row(c: CaseComment, topId: string, child?: boolean) {
    const k = KIND_STYLE[c.kind || 'comment'] || KIND_STYLE.comment
    const isOwn = currentDentist?.id === c.dentist_id
    const isAuthor = c.dentist_id === caseAuthorId
    const n = c.helpful_count || 0
    const name = c.dentist?.name === 'You' ? 'You' : c.dentist?.student ? cleanName(c.dentist?.name) : drName(c.dentist?.name)
    const bubble = c.asker_marked && !isAuthor
      ? { background: '#F0FDF4', border: '1px solid #BBF7D0' }
      : isAuthor ? { background: '#FFFBEB', border: '1px solid #FDE68A' }
      : { background: '#F8FAFC', border: '1px solid #E2E8F0' }
    return (
      <div key={c.id} id={`reply-${c.id}`} style={{
        display: 'flex', gap: 10, padding: child ? '8px 0' : '12px 0', scrollMarginTop: 90,
        borderRadius: 12, transition: 'box-shadow .3s', boxShadow: flash === c.id ? '0 0 0 2px #1D4ED8, 0 0 0 6px #DBEAFE' : 'none',
      }}>
        {c.dentist?.slug
          ? <a href={`/professional/${c.dentist.slug}`} aria-label={name} style={{ display: 'inline-flex', flex: 'none' }}><Avatar name={name} photo={c.dentist?.photo || null} size={child ? 30 : 40} /></a>
          : <Avatar name={name} photo={c.dentist?.photo || null} size={child ? 30 : 40} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {c.dentist?.slug
              ? <a href={`/professional/${c.dentist.slug}`} style={{ fontSize: 14, fontWeight: 800, color: '#0F1923', textDecoration: 'none' }}>{name}</a>
              : <span style={{ fontSize: 14, fontWeight: 800, color: '#0F1923' }}>{name}</span>}
            {c.dentist?.student && <span style={STUDENT_TAG_STYLE}>Student</span>}
            {c.dentist?.is_verified && !c.dentist?.student && <span title="Registration Checked" aria-label="Verified" style={{ display: 'inline-grid', placeItems: 'center', width: 16, height: 16, borderRadius: '50%', background: '#1D4ED8', color: '#fff', fontSize: 10, fontWeight: 800 }}>✓</span>}
            {isAuthor && <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#FEF3C7', color: '#92400E' }}>Case Author</span>}
            {!child && (c.kind || 'comment') !== 'comment' && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: k.bg, color: k.color }}>{k.label}</span>
            )}
          </div>
          <div style={{ fontSize: 12, color: '#64748B', lineHeight: 1.4, marginTop: 1 }}>
            {[c.dentist?.line, alertWhen(c.created_at), c.edited_at ? 'Edited' : ''].filter(Boolean).join(' · ')}
          </div>
          {editing?.id === c.id ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
              <label htmlFor={`edit-${c.id}`} style={{ position: 'absolute', left: -9999 }}>Edit your reply</label>
              <textarea id={`edit-${c.id}`} rows={3} value={editing.text} maxLength={4000} autoFocus
                onChange={e => setEditing({ id: c.id, text: e.target.value })}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #1D4ED8', fontSize: 15, fontFamily: 'var(--font-body)', boxSizing: 'border-box', resize: 'vertical', minHeight: 70 }} />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setEditing(null)} style={{ ...act, minHeight: 40, padding: '0 12px' }}>Cancel</button>
                <button type="button" onClick={saveEdit} disabled={saving || !editing.text.trim()}
                  style={{ minHeight: 40, padding: '0 16px', background: saving || !editing.text.trim() ? '#93C5FD' : '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, cursor: saving ? 'wait' : 'pointer' }}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          ) : (
            <p style={{ ...bubble, borderRadius: '4px 14px 14px 14px', padding: '9px 12px', margin: '6px 0 0', fontSize: 14.5, color: '#1E293B', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><MentionText text={c.content} people={c.mentions} /></p>
          )}
          {c.asker_marked && !isAuthor && (
            <div style={{ fontSize: 12, fontWeight: 700, color: '#047857', marginTop: 6 }}>✓ Marked helpful by {caseAuthorName}</div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
            {currentDentist && !isOwn ? (
              <button type="button" onClick={() => toggleHelpful(c.id)} disabled={busy.has(c.id)} aria-pressed={!!c.viewer_marked} style={{ ...act, color: c.viewer_marked ? '#047857' : '#64748B', opacity: busy.has(c.id) ? 0.6 : 1 }}>
                {c.viewer_marked ? '▲ Helpful' : '▲ Mark helpful'}{n ? ` · ${n}` : ''}
              </button>
            ) : n > 0 ? (
              <span style={{ ...act, display: 'inline-flex', alignItems: 'center', color: '#047857', cursor: 'default' }}>▲ {n} found this helpful</span>
            ) : null}
            {currentDentist && !isOwn && c.dentist_id && (
              <SayThanks key={`thx-${c.id}`} commentId={c.id} toName={name} initialThanked={!!c.viewer_thanked} />
            )}
            {canPost && (
              <button type="button" onClick={() => setReplyTo({ topId, id: c.id, name })} style={{ ...act, color: '#1D4ED8' }}>
                Reply
              </button>
            )}
            {messagesOn && currentDentist && !isOwn && c.dentist?.slug && (
              <a href={`/messages/to/${c.dentist.slug}`} style={{ ...act, color: '#1D4ED8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                Message Privately
              </a>
            )}
            {currentDentist && !isOwn && c.dentist_id && (
              <span style={{ marginLeft: 'auto' }}>
                <ContentMenu reportUrl={`/api/case-comments/${c.id}/report`} what="comment" authorId={c.dentist_id} authorName={c.dentist?.name} onBlocked={hideAuthor} />
              </span>
            )}
            {isOwn && (confirmDel === c.id ? (
              <span style={{ fontSize: 12.5, color: '#B91C1C', fontWeight: 700 }}>
                Delete for everyone?{' '}
                <button type="button" onClick={() => remove(c.id)} style={{ ...act, color: '#B91C1C', textDecoration: 'underline' }}>Yes, delete</button>
                <button type="button" onClick={() => setConfirmDel(null)} style={act}>Keep It</button>
              </span>
            ) : (
              <>
                {editing?.id !== c.id && (
                  <button type="button" onClick={() => { setConfirmDel(null); setEditing({ id: c.id, text: c.content }) }} style={{ ...act, fontWeight: 600, color: '#64748B' }}>Edit</button>
                )}
                <button type="button" onClick={() => setConfirmDel(c.id)} style={{ ...act, fontWeight: 600, color: '#94A3B8' }}>Delete</button>
              </>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <section id="discussion" style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 18, margin: '0 0 18px', scrollMarginTop: 80 }}>
      <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 18, color: '#0F1923', margin: '0 0 12px' }}>
        Discussion <span style={{ color: '#64748B', fontWeight: 600 }}>· {comments.length}</span>
      </h2>

      {tops.length > 1 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 6 }}>
          <button type="button" onClick={() => setTab('helpful')} style={chip(tab === 'helpful')}>Most Helpful</button>
          <button type="button" onClick={() => setTab('all')} style={chip(tab === 'all')}>Newest</button>
          <button type="button" onClick={() => setTab('question')} style={chip(tab === 'question')}>Questions</button>
          <button type="button" onClick={() => setTab('suggestion')} style={chip(tab === 'suggestion')}>Suggestions</button>
        </div>
      )}

      {shown.length === 0 ? (
        <p style={{ fontSize: 14, color: '#475569', margin: '0 0 16px' }}>
          {comments.length === 0 ? 'No replies yet. Be the first to help.' : 'Nothing in this tab yet.'}
        </p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 12px' }}>
          {shown.map((c, i) => {
            const answers = kids.get(c.id) || []
            const expanded = open.has(c.id)
            const visible = expanded ? answers : answers.slice(0, SHOW_KIDS)
            const hidden = answers.length - visible.length
            const boxHere = replyTo?.topId === c.id
            return (
              <li key={c.id} style={{ borderTop: i ? '1px solid #F1F5F9' : 'none' }}>
                {row(c, c.id)}
                {(visible.length > 0 || hidden > 0 || boxHere) && (
                  <div style={{ marginLeft: 20, paddingLeft: 12, borderLeft: '2px solid #E2E8F0', marginBottom: 8 }}>
                    {visible.map(k => row(k, c.id, true))}
                    {hidden > 0 && (
                      <button type="button" onClick={() => setOpen(prev => new Set(prev).add(c.id))} style={{ ...act, color: '#1D4ED8' }}>
                        View {hidden} more repl{hidden === 1 ? 'y' : 'ies'}
                      </button>
                    )}
                    {boxHere && (
                      <form onSubmit={submitReply} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 0' }}>
                        <label htmlFor={`answer-${c.id}`} style={{ fontSize: 12.5, fontWeight: 700, color: '#475569' }}>Replying to {replyTo!.name}</label>
                        <MentionTextarea id={`answer-${c.id}`} boxRef={replyBox} rows={2} value={replyText} onChange={setReplyText} people={replyTagged} onPeople={setReplyTagged}
                          placeholder="Your answer (type @ to tag a colleague)"
                          style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #1D4ED8', fontSize: 15, fontFamily: 'var(--font-body)', boxSizing: 'border-box', resize: 'vertical', minHeight: 70 }} />
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                          <button type="button" onClick={() => { setReplyTo(null); setReplyText('') }} style={{ ...act, minHeight: 40, padding: '0 12px' }}>Cancel</button>
                          <button type="submit" disabled={posting || !replyText.trim()}
                            style={{ minHeight: 40, padding: '0 16px', background: posting || !replyText.trim() ? '#93C5FD' : '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, cursor: posting ? 'wait' : 'pointer' }}>
                            {posting ? 'Posting…' : 'Reply'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {err && <div style={{ fontSize: 13, color: '#B91C1C', marginBottom: 10, fontWeight: 600 }}>{err}</div>}

      {!discussionEnabled ? (
        <div style={{ background: '#F8FAFC', border: '1px dashed #E2E8F0', borderRadius: 10, padding: '14px 16px', fontSize: 13, color: '#475569' }}>
          The author has turned off discussion on this case.
        </div>
      ) : !currentDentist ? null : !(currentDentist.is_verified || currentDentist.student) ? (
        <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 10, padding: '14px 16px', fontSize: 13, color: '#92400E' }}>
          Replies are open to dentists whose registration number has been checked. Add your registration number on your city dashboard to get verified.
        </div>
      ) : (
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #E2E8F0', paddingTop: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Avatar name={currentDentist.name || 'You'} photo={currentDentist.photo || null} size={32} />
            <label htmlFor="new-comment" style={{ fontSize: 14, fontWeight: 700, color: '#0F1923' }}>
              {currentDentist.id === caseAuthorId ? 'Add an Update or Answer' : 'Add Your View'}
            </label>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['suggestion', 'question', 'comment'] as const).map(k => (
              <button key={k} type="button" onClick={() => setKind(k)} style={{ ...chip(kind === k), minHeight: 34, background: kind === k ? '#1D4ED8' : '#fff', borderColor: kind === k ? '#1D4ED8' : '#CBD5E1' }}>
                {KIND_STYLE[k].label}
              </button>
            ))}
          </div>
          <MentionTextarea id="new-comment" rows={3} value={content} onChange={setContent} people={tagged} onPeople={setTagged}
            placeholder={kind === 'question' ? 'What would you like to know about this case?' : 'What would you do? Clinical advice only, no promotion. Type @ to tag a colleague.'}
            style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 15, fontFamily: 'var(--font-body)', boxSizing: 'border-box', resize: 'vertical', minHeight: 90 }} />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" disabled={posting || !content.trim()}
              style={{ minHeight: 46, padding: '0 20px', background: posting || !content.trim() ? '#93C5FD' : '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 700, cursor: posting ? 'wait' : 'pointer' }}>
              {posting ? 'Posting…' : 'Post Reply'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
