'use client'

// Private dentist-to-dentist messages on dentistinindia.in (approved mockup
// 3 Dec 2026, dentist-messages/mockup.html). Chats + Requests on the left
// and the open chat on the right; on phones one at a time. Polls for new
// messages (6 s in an open chat, 20 s for the list). API: /api/messages.

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'

interface Person { id: string; name: string; slug: string; photo: string | null; line: string; verified: boolean; onNetwork: boolean }
interface Chat { id: string; other: Person; status: string; requestSide: 'incoming' | 'outgoing' | null; preview: string; lastAt: string | null; lastFromMe: boolean; unread: boolean; muted: boolean }
interface Msg { id: string; mine: boolean; body: string; at: string; case: { title: string; href: string; photo: string | null } | null; edited?: boolean; deleted?: boolean }
interface Thread {
  id: string | null; other: Person; status: 'request' | 'accepted' | 'ignored' | 'new'
  requestSide: 'incoming' | 'outgoing' | null; messages: Msg[]; otherReadAt: string | null; muted: boolean
  blockedReason: string | null; invite: { needed: boolean; left: number } | null
  job?: { title: string; clinic: string; pay: string; href: string; open: boolean } | null
}
type Initial = { kind: 'inbox' } | { kind: 'chat'; id: string } | { kind: 'to'; slug: string }
type Sel = { kind: 'chat'; id: string } | { kind: 'to'; slug: string } | null

// What can change on screen while a chat is open: new, edited or deleted messages.
const msgsKey = (ms: Msg[]) => ms.map(m => `${m.id}:${m.deleted ? 'x' : m.edited ? 'e' : ''}:${m.body}`).join('|')

const BLUE = '#1D4ED8', INK = '#0F1923', MUTE = '#64748B', LINE = '#E2E8F0'
const COLORS = ['#1D4ED8', '#7C3AED', '#0891B2', '#DB2777', '#B45309', '#095C99']
const PHONE_RE = /(?:\+?91[\s-]?)?[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}\b|\b\d{10}\b/
const PATIENT_RE = /\bpatient'?s?\s+(?:name|number|phone|mobile|contact|address)\b/i
const REASONS = ['Spam or selling', 'Asking for patient details', 'Rude or harassing', 'Not a real dentist', 'Something else']

function useWide(): boolean {
  const [wide, setWide] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 860px)')
    const on = () => setWide(mq.matches)
    on(); mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || 'D'
}

function colorOf(id: string) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length] }

function Avatar({ p, size = 40 }: { p: Person; size?: number }) {
  return (
    <span style={{ width: size, height: size, flex: 'none', borderRadius: '50%', overflow: 'hidden', background: colorOf(p.id), color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: Math.round(size * 0.36) }}>
      {p.photo ? <img src={p.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initialsOf(p.name.replace(/^Dr\.?\s*/i, ''))}
    </span>
  )
}

function when(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso), now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  const days = (now.getTime() - d.getTime()) / 86400000
  if (days < 6) return d.toLocaleDateString('en-IN', { weekday: 'short' })
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
function dayLabel(iso: string): string {
  const d = new Date(iso), now = new Date()
  if (d.toDateString() === now.toDateString()) return 'Today'
  const y = new Date(now.getTime() - 86400000)
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

async function getJson<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const res = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } }).catch(() => null)
  if (!res) return { ok: false, status: 0, data: { error: 'No internet connection. Please try again.' } as T & { error?: string } }
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

export default function MessagesApp({ meId, initial }: { meId: string; initial: Initial }) {
  const wide = useWide()
  const [chats, setChats] = useState<Chat[]>([])
  const [requests, setRequests] = useState<Chat[]>([])
  const [claimed, setClaimed] = useState(true)
  const [inboxLoaded, setInboxLoaded] = useState(false)
  const [inboxErr, setInboxErr] = useState('')
  const [tab, setTab] = useState<'chats' | 'requests'>('chats')
  const [sel, setSel] = useState<Sel>(initial.kind === 'inbox' ? null : initial)

  const loadInbox = useCallback(async () => {
    const r = await getJson<{ chats: Chat[]; requests: Chat[]; claimed: boolean }>('/api/messages')
    if (!r.ok) { setInboxErr(r.data.error || 'Could not load messages.'); return }
    setChats(r.data.chats || []); setRequests(r.data.requests || []); setClaimed(!!r.data.claimed)
    setInboxErr(''); setInboxLoaded(true)
  }, [])
  useEffect(() => {
    const first = setTimeout(loadInbox, 0)
    const t = setInterval(() => { if (document.visibilityState === 'visible') loadInbox() }, 20000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [loadInbox])

  // Keep the address bar in step so Back and shared links work.
  const open = useCallback((next: Sel) => {
    setSel(next)
    const url = !next ? '/messages' : next.kind === 'chat' ? `/messages/${next.id}` : `/messages/to/${encodeURIComponent(next.slug)}`
    if (window.location.pathname !== url) window.history.pushState(null, '', url)
  }, [])
  useEffect(() => {
    const onPop = () => {
      const p = window.location.pathname
      const m = /^\/messages\/([0-9a-f-]{36})$/i.exec(p)
      const t = /^\/messages\/to\/([^/]+)$/.exec(p)
      setSel(m ? { kind: 'chat', id: m[1] } : t ? { kind: 'to', slug: decodeURIComponent(t[1]) } : null)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const selectedId = sel?.kind === 'chat' ? sel.id : null
  const list = tab === 'chats' ? chats : requests
  const showList = wide || !sel
  const showChat = wide || !!sel

  const listPane = (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, borderRight: wide ? `1px solid ${LINE}` : 'none', background: '#fff', height: '100%' }}>
      <div style={{ padding: '14px 14px 10px', borderBottom: `1px solid ${LINE}` }}>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 22, margin: '0 0 10px', color: INK }}>Messages</h1>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['chats', 'requests'] as const).map(k => (
            <button key={k} type="button" onClick={() => setTab(k)} style={{ minHeight: 36, padding: '0 14px', borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)', border: `1px solid ${tab === k ? INK : LINE}`, background: tab === k ? INK : '#fff', color: tab === k ? '#fff' : INK }}>
              {k === 'chats' ? 'Chats' : `Requests${requests.length ? ` · ${requests.length}` : ''}`}
            </button>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
        {inboxErr && <p style={{ padding: 16, margin: 0, color: '#B91C1C', fontSize: 14 }}>{inboxErr}</p>}
        {!inboxLoaded && !inboxErr && <p style={{ padding: 16, margin: 0, color: MUTE, fontSize: 14 }}>Loading…</p>}
        {inboxLoaded && list.length === 0 && (
          <div style={{ padding: '28px 18px', color: MUTE, fontSize: 14, lineHeight: 1.6 }}>
            {tab === 'chats'
              ? <>No chats yet. Open any dentist&apos;s profile or a case and tap <b>Message</b> to start one. <Link href="/experts" style={{ color: BLUE, fontWeight: 700, textDecoration: 'none' }}>Find a Dentist</Link></>
              : 'No message requests. When a dentist you haven’t talked to messages you, it waits here.'}
          </div>
        )}
        {list.map(c => {
          const active = selectedId === c.id
          return (
            <button key={c.id} type="button" onClick={() => open({ kind: 'chat', id: c.id })}
              style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '11px 14px', border: 'none', borderBottom: '1px solid #F1F5F9', background: active ? '#EFF6FF' : '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body)' }}>
              <Avatar p={c.other} size={42} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 800, fontSize: 14.5, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.other.name}</span>
                  {c.muted && <span title="Muted" style={{ fontSize: 11, color: MUTE }}>🔕</span>}
                  <span style={{ marginLeft: 'auto', fontSize: 11.5, color: '#94A3B8', whiteSpace: 'nowrap' }}>{when(c.lastAt)}</span>
                </span>
                <span style={{ display: 'block', fontSize: 13, color: c.unread ? INK : MUTE, fontWeight: c.unread ? 700 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.requestSide === 'outgoing' ? 'Request sent · ' : ''}{c.preview}
                </span>
              </span>
              {(c.unread || c.requestSide === 'incoming') && <span style={{ width: 10, height: 10, borderRadius: '50%', background: BLUE, flex: 'none' }} />}
            </button>
          )
        })}
      </div>
      <p style={{ margin: 0, padding: '10px 14px', fontSize: 12, color: '#94A3B8', borderTop: `1px solid ${LINE}` }}>Only dentists on DentistIn can message you.</p>
    </div>
  )

  return (
    <main style={{ maxWidth: 1100, width: '100%', margin: '0 auto', padding: wide ? '18px 16px 28px' : 0, flex: 1, display: 'flex' }}>
      <div style={{
        flex: 1, display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 320px) minmax(0, 1fr)' : 'minmax(0, 1fr)',
        height: wide ? 'calc(100vh - 140px)' : 'calc(100vh - 66px)', minHeight: 480,
        border: wide ? `1px solid ${LINE}` : 'none', borderRadius: wide ? 14 : 0, overflow: 'hidden', background: '#fff',
      }}>
        {showList && listPane}
        {showChat && (sel
          ? <ChatPane key={sel.kind === 'chat' ? sel.id : `to:${sel.slug}`} meId={meId} sel={sel} wide={wide} claimed={claimed}
              onBack={() => open(null)} onOpened={id => { if (sel.kind === 'to') { setSel({ kind: 'chat', id }); window.history.replaceState(null, '', `/messages/${id}`) } }}
              onChanged={loadInbox} />
          : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: MUTE, fontSize: 15, padding: 24, textAlign: 'center', background: '#F8FAFC' }}>
              Pick a chat, or tap Message on any dentist&apos;s profile to start one.
            </div>)}
      </div>
    </main>
  )
}

function ChatPane({ meId, sel, wide, claimed, onBack, onOpened, onChanged }: {
  meId: string; sel: NonNullable<Sel>; wide: boolean; claimed: boolean
  onBack: () => void; onOpened: (id: string) => void; onChanged: () => void
}) {
  void meId
  const [thread, setThread] = useState<Thread | null>(null)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendErr, setSendErr] = useState('')
  const [menu, setMenu] = useState<null | 'menu' | 'report' | 'block' | 'share' | 'done' | 'msg' | 'msgdel'>(null)
  // Edit or delete your own message (7 Dec 2026).
  const [picked, setPicked] = useState<Msg | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [doneText, setDoneText] = useState('')
  const [reason, setReason] = useState(REASONS[0])
  const [alsoBlock, setAlsoBlock] = useState(true)
  const [myCases, setMyCases] = useState<Array<{ id: string; title: string; status: string }> | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const convId = sel.kind === 'chat' ? sel.id : thread?.id || null

  const load = useCallback(async () => {
    const url = sel.kind === 'chat' ? `/api/messages/${sel.id}` : `/api/messages/with/${encodeURIComponent(sel.slug)}`
    const r = await getJson<{ thread: Thread }>(url)
    if (!r.ok) { setErr(r.data.error || 'Could not open this chat.'); return }
    setThread(prev => {
      if (prev && msgsKey(prev.messages) === msgsKey(r.data.thread.messages) && prev.otherReadAt === r.data.thread.otherReadAt && prev.status === r.data.thread.status) return prev
      return r.data.thread
    })
    setErr('')
  }, [sel])
  useEffect(() => {
    const first = setTimeout(load, 0)
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, 6000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [load])
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }) }, [thread?.messages.length])
  // Opening a chat marks it read: refresh the list's dots.
  useEffect(() => { if (thread?.id) onChanged() }, [thread?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const warn = PHONE_RE.test(draft)
    ? 'Looks like a phone number. Please don’t share patient contact details here.'
    : PATIENT_RE.test(draft) ? 'Please don’t share patient names or contact details here. Share a case instead (faces covered).' : ''

  async function saveEdit() {
    const body = draft.trim()
    if (!body || sending || !editingId) return
    setSending(true); setSendErr('')
    const r = await getJson<{ message: { id: string; body: string; edited: boolean } }>('/api/dm-messages/' + editingId, { method: 'PATCH', body: JSON.stringify({ body }) })
    setSending(false)
    if (!r.ok) { setSendErr(r.data.error || 'Could not save. Please try again.'); return }
    const m = r.data.message
    setThread(t => t && { ...t, messages: t.messages.map(x => x.id === m.id ? { ...x, body: m.body, edited: m.edited || x.edited } : x) })
    setEditingId(null); setDraft('')
    onChanged()
  }

  async function deleteMsg() {
    if (!picked) return
    const id = picked.id
    setMenu(null); setPicked(null); setSendErr('')
    const r = await getJson('/api/dm-messages/' + id, { method: 'DELETE' })
    if (!r.ok) { setSendErr(r.data.error || 'Could not delete. Please try again.'); return }
    setThread(t => t && { ...t, messages: t.messages.map(x => x.id === id ? { ...x, body: '', case: null, deleted: true, edited: false } : x) })
    if (editingId === id) { setEditingId(null); setDraft('') }
    onChanged()
  }

  function pick(m: Msg) { setPicked(m); setMenu('msg') }

  async function send(caseId?: string) {
    if (editingId && !caseId) return saveEdit()
    const body = draft.trim()
    if ((!body && !caseId) || sending || !thread) return
    setSending(true); setSendErr('')
    const r = await getJson<{ conversationId: string; message: Msg; invited: boolean }>('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ ...(convId ? { conversationId: convId } : { toSlug: thread.other.slug }), body: caseId ? '' : body, caseId: caseId || null }),
    })
    setSending(false)
    if (!r.ok) { setSendErr(r.data.error || 'Could not send. Please try again.'); return }
    if (!caseId) setDraft('')
    setMenu(null)
    setThread(t => t && {
      ...t, id: r.data.conversationId,
      status: t.status === 'new' ? 'request' : t.status === 'request' && t.requestSide === 'incoming' ? 'accepted' : t.status,
      requestSide: t.status === 'new' ? 'outgoing' : t.requestSide === 'incoming' ? null : t.requestSide,
      messages: [...t.messages, r.data.message],
    })
    if (!convId) onOpened(r.data.conversationId)
    onChanged()
  }

  async function act(action: 'accept' | 'ignore' | 'mute' | 'unmute') {
    if (!convId) return
    const r = await getJson('/api/messages/' + convId, { method: 'POST', body: JSON.stringify({ action }) })
    if (!r.ok) { setSendErr(r.data.error || 'Could not save.'); return }
    setMenu(null)
    if (action === 'ignore') { onChanged(); onBack(); return }
    setThread(t => t && (action === 'accept' ? { ...t, status: 'accepted', requestSide: null } : { ...t, muted: action === 'mute' }))
    onChanged()
  }

  async function report() {
    if (!convId) return
    const r = await getJson('/api/messages/' + convId + '/report', { method: 'POST', body: JSON.stringify({ reason, block: alsoBlock }) })
    if (!r.ok) { setSendErr(r.data.error || 'Could not send the report.'); return }
    setDoneText(alsoBlock ? `Reported and blocked. ${thread?.other.name} won’t be told.` : `Thanks. Our team will review it within a day. ${thread?.other.name} won’t be told.`)
    setMenu('done'); onChanged()
  }

  async function block() {
    if (!thread) return
    const r = await getJson('/api/dentist-blocks', { method: 'POST', body: JSON.stringify({ dentistId: thread.other.id }) })
    if (!r.ok) { setSendErr(r.data.error || 'Could not block.'); return }
    setDoneText(`${thread.other.name} is blocked. They can’t message you, and you won’t see their cases. They won’t be told.`)
    setMenu('done'); onChanged()
  }

  async function openShare() {
    setMenu('share')
    if (!myCases) {
      const r = await getJson<{ cases: Array<{ id: string; title: string; status: string }> }>('/api/messages/cases')
      setMyCases(r.ok ? r.data.cases || [] : [])
    }
  }

  const iconBtn: React.CSSProperties = { width: 40, height: 40, borderRadius: 10, border: `1px solid ${LINE}`, background: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: INK, flex: 'none' }

  if (err) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 20, background: '#F8FAFC' }}>
        {!wide && <button type="button" onClick={onBack} style={{ ...iconBtn, width: 'auto', padding: '0 12px' }}>← Messages</button>}
        <p style={{ margin: 0, color: INK, fontSize: 15 }}>{err}</p>
      </div>
    )
  }
  if (!thread) return <div style={{ padding: 20, color: MUTE, background: '#F8FAFC' }}>Loading…</div>

  const o = thread.other
  const incoming = thread.requestSide === 'incoming'
  const lastMine = [...thread.messages].reverse().find(m => m.mine)
  const seen = !!(lastMine && thread.otherReadAt && thread.otherReadAt >= lastMine.at)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', background: '#F8FAFC', position: 'relative' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: '#fff', borderBottom: `1px solid ${LINE}` }}>
        {!wide && <button type="button" onClick={onBack} aria-label="Back to messages" style={iconBtn}>←</button>}
        <Link href={`/professional/${o.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, textDecoration: 'none', color: INK }}>
          <Avatar p={o} size={38} />
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 800, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {o.name}{o.verified && <span title="Registration Checked" style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 800, padding: '1px 6px', borderRadius: 6, background: '#DCFCE7', color: '#166534', verticalAlign: 2 }}>✓ Verified</span>}
            </span>
            <span style={{ display: 'block', fontSize: 12.5, color: MUTE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.line}</span>
          </span>
        </Link>
        {thread.id && <button type="button" onClick={() => setMenu('menu')} aria-label="Chat options" style={iconBtn}>⋯</button>}
      </div>
      <div style={{ background: '#FEF3C7', color: '#92400E', fontSize: 12.5, padding: '6px 12px', textAlign: 'center' }}>
        Private chat. Don&apos;t share patient names, phone numbers or faces.
      </div>
      {thread.job && (
        <Link href={thread.job.href} style={{ display: 'block', margin: '10px 12px 0', background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: '8px 12px', fontSize: 13.5, color: '#0F1923', textDecoration: 'none' }}>
          <b>💼 {thread.job.title}</b> · {thread.job.clinic} · {thread.job.pay}{!thread.job.open && <span style={{ color: '#92400E' }}> · Closed</span>}
        </Link>
      )}

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0, padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {thread.status === 'new' && thread.invite?.needed && (
          <div style={{ background: '#EAF6FF', border: '1px solid #B9DDF6', borderRadius: 12, padding: '12px 14px', fontSize: 14, color: '#084A7C', lineHeight: 1.55 }}>
            <b style={{ color: '#073D66' }}>{o.name} isn&apos;t on DentistIn India yet.</b> We&apos;ll send your message as a WhatsApp invite. They read it after claiming their free profile.
            {' '}{thread.invite.left > 0 ? `You can invite ${thread.invite.left} more dentist${thread.invite.left === 1 ? '' : 's'} today.` : 'You’ve used today’s 3 invites. Try again tomorrow.'}
          </div>
        )}
        {thread.status === 'new' && !thread.invite?.needed && (
          <p style={{ margin: 'auto 0 0', textAlign: 'center', color: MUTE, fontSize: 13.5, lineHeight: 1.5 }}>
            Say hello to {o.name}. Your first message arrives as a request they can accept.
          </p>
        )}
        {thread.messages.map((m, i) => {
          const prev = thread.messages[i - 1]
          const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString()
          const own = m.mine && !m.deleted
          return (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {newDay && <span style={{ alignSelf: 'center', fontSize: 11.5, color: MUTE, background: LINE, borderRadius: 8, padding: '2px 9px' }}>{dayLabel(m.at)}</span>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: m.mine ? 'flex-end' : 'flex-start' }}>
              {own && (
                <button type="button" onClick={() => pick(m)} aria-label="Edit or delete this message" title="Edit or Delete"
                  style={{ width: 32, height: 32, flex: 'none', borderRadius: 8, border: 'none', background: 'transparent', color: '#94A3B8', cursor: 'pointer', fontSize: 16 }}>⋯</button>
              )}
              {m.deleted ? (
                <div style={{
                  maxWidth: '78%', padding: '8px 12px', borderRadius: 16, background: '#fff', border: `1px dashed #CBD5E1`,
                  color: '#94A3B8', fontStyle: 'italic', fontSize: 14,
                }}>
                  This message was deleted
                  <span style={{ display: 'block', fontSize: 10.5, fontStyle: 'normal', textAlign: 'right', marginTop: 2 }}>{when(m.at)}</span>
                </div>
              ) : m.case ? (
                <a href={m.case.href} style={{ width: 'min(300px, 82%)', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 14, overflow: 'hidden', textDecoration: 'none', color: INK }}>
                  {m.case.photo && <img src={m.case.photo} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }} />}
                  <span style={{ display: 'block', padding: '8px 11px', fontSize: 13.5 }}>
                    <b style={{ display: 'block', color: BLUE, fontSize: 12 }}>Shared a Case</b>{m.case.title}
                    <span style={{ display: 'block', fontSize: 11, color: '#94A3B8', marginTop: 2 }}>{when(m.at)}</span>
                  </span>
                </a>
              ) : (
                <div style={{
                  maxWidth: '78%', padding: '8px 12px', borderRadius: 16,
                  borderBottomRightRadius: m.mine ? 4 : 16, borderBottomLeftRadius: m.mine ? 16 : 4,
                  background: m.mine ? BLUE : '#fff', color: m.mine ? '#fff' : '#1E293B', border: m.mine ? 'none' : `1px solid ${LINE}`,
                  fontSize: 14.5, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                }}>
                  {m.body}
                  <span style={{ display: 'block', fontSize: 10.5, opacity: 0.7, textAlign: 'right', marginTop: 2 }}>
                    {m.edited ? 'Edited · ' : ''}{when(m.at)}{m === lastMine && seen ? ' · Seen' : ''}
                  </span>
                </div>
              )}
              </div>
            </div>
          )
        })}
        {thread.requestSide === 'outgoing' && thread.messages.length > 0 && (
          <p style={{ margin: '4px 0 0', textAlign: 'center', color: MUTE, fontSize: 12.5 }}>
            Sent as a request. {o.name} can accept or ignore it. You can send up to 5 messages before they reply.
          </p>
        )}
        <div ref={bottom} />
      </div>

      {/* Footer: request buttons, notes, or the composer */}
      <div style={{ background: '#fff', borderTop: `1px solid ${LINE}`, padding: '10px 12px 12px' }}>
        {sendErr && <p style={{ margin: '0 0 8px', color: '#B91C1C', fontSize: 13 }}>{sendErr}</p>}
        {thread.blockedReason ? (
          <p style={{ margin: 0, color: MUTE, fontSize: 14, textAlign: 'center' }}>{thread.blockedReason}</p>
        ) : incoming ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ margin: 0, color: MUTE, fontSize: 13, textAlign: 'center' }}>Accept to reply. {o.name} won&apos;t know you&apos;ve seen this until you do.</p>
            <button type="button" onClick={() => act('accept')} style={{ minHeight: 44, borderRadius: 10, border: 'none', background: BLUE, color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Accept</button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => act('ignore')} style={{ flex: 1, minHeight: 42, borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: INK, fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Ignore</button>
              <button type="button" onClick={() => setMenu('report')} style={{ flex: 1, minHeight: 42, borderRadius: 10, border: 'none', background: '#FEE2E2', color: '#B91C1C', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Block or Report</button>
            </div>
          </div>
        ) : !claimed ? (
          <p style={{ margin: 0, fontSize: 14, textAlign: 'center', color: INK }}>
            <Link href="/claim" style={{ color: BLUE, fontWeight: 700, textDecoration: 'none' }}>Claim Your Free Profile</Link> to reply. It takes a minute.
          </p>
        ) : thread.invite?.needed && thread.status === 'new' && thread.invite.left <= 0 ? null : (
          <form onSubmit={e => { e.preventDefault(); send() }} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {warn && <div style={{ background: '#FEF3C7', color: '#92400E', fontSize: 12.5, borderRadius: 10, padding: '7px 10px' }}>{warn}</div>}
            {editingId && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#EFF6FF', color: '#1E3A8A', fontSize: 13, fontWeight: 600, borderRadius: 10, padding: '6px 10px' }}>
                <span style={{ flex: 1 }}>Editing Message</span>
                <button type="button" onClick={() => { setEditingId(null); setDraft('') }} style={{ background: 'none', border: 'none', color: '#1D4ED8', fontWeight: 700, fontSize: 13, cursor: 'pointer', minHeight: 32, fontFamily: 'var(--font-body)' }}>Cancel</button>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              {!editingId && <button type="button" onClick={openShare} title="Share a Case" aria-label="Share one of your cases" style={iconBtn}>＋</button>}
              <textarea value={draft} onChange={e => setDraft(e.target.value.slice(0, 2000))} rows={1} placeholder="Message…"
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && wide) { e.preventDefault(); send() } }}
                style={{ flex: 1, minWidth: 0, resize: 'none', maxHeight: 140, minHeight: 42, padding: '10px 14px', borderRadius: 20, border: '1px solid #CBD5E1', fontSize: 16, fontFamily: 'var(--font-body)', lineHeight: 1.35, color: INK }} />
              <button type="submit" disabled={sending || !draft.trim()} aria-label={editingId ? 'Save' : 'Send'} style={{ ...iconBtn, borderRadius: '50%', border: 'none', background: draft.trim() ? BLUE : '#CBD5E1', color: '#fff', opacity: sending ? 0.6 : 1 }}>{editingId ? '✓' : '➤'}</button>
            </div>
          </form>
        )}
      </div>

      {/* Sheets */}
      {menu && (
        <div onClick={() => setMenu(null)} style={{ position: 'absolute', inset: 0, background: 'rgba(15,25,35,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 5 }}>
          <div onClick={e => e.stopPropagation()} role="dialog" style={{ width: '100%', maxWidth: 480, background: '#fff', borderRadius: '18px 18px 0 0', padding: '14px 18px 20px', maxHeight: '85%', overflowY: 'auto' }}>
            {menu === 'menu' && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {[
                  { label: 'Profile', go: () => { window.location.href = `/professional/${o.slug}` } },
                  { label: thread.muted ? 'Turn alerts on for this chat' : 'Mute this chat', go: () => act(thread.muted ? 'unmute' : 'mute') },
                  { label: `Report ${o.name}`, go: () => setMenu('report'), red: true },
                  { label: `Block ${o.name}`, go: () => setMenu('block'), red: true },
                ].map(it => (
                  <button key={it.label} type="button" onClick={it.go} style={{ minHeight: 50, textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid #F1F5F9', fontSize: 15, fontWeight: 600, color: it.red ? '#B91C1C' : INK, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>{it.label}</button>
                ))}
              </div>
            )}
            {menu === 'msg' && picked && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {!picked.case && (
                  <button type="button" onClick={() => { setEditingId(picked.id); setDraft(picked.body); setMenu(null); setPicked(null) }} style={{ minHeight: 50, textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid #F1F5F9', fontSize: 15, fontWeight: 600, color: INK, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Edit Message</button>
                )}
                <button type="button" onClick={() => setMenu('msgdel')} style={{ minHeight: 50, textAlign: 'left', background: 'none', border: 'none', fontSize: 15, fontWeight: 600, color: '#B91C1C', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Delete for Everyone</button>
              </div>
            )}
            {menu === 'msgdel' && picked && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <b style={{ fontSize: 16 }}>Delete this message?</b>
                <span style={{ fontSize: 14, color: '#334155', lineHeight: 1.55 }}>It will be removed for you and {o.name}. They&apos;ll see &ldquo;This message was deleted&rdquo;.</span>
                <button type="button" onClick={deleteMsg} style={{ minHeight: 46, borderRadius: 10, border: 'none', background: '#DC2626', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Delete for Everyone</button>
              </div>
            )}
            {menu === 'report' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <b style={{ fontSize: 16 }}>Report this chat</b>
                <span style={{ fontSize: 13, color: MUTE, marginBottom: 6 }}>{o.name} won&apos;t be told. Their last 5 messages go to the DentistIn team, who review it within a day.</span>
                {REASONS.map(r => (
                  <label key={r} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14.5, borderBottom: '1px solid #F1F5F9', cursor: 'pointer' }}>
                    <input type="radio" name="dm-reason" checked={reason === r} onChange={() => setReason(r)} /> {r}
                  </label>
                ))}
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14.5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={alsoBlock} onChange={e => setAlsoBlock(e.target.checked)} /> Also block {o.name}
                </label>
                <button type="button" onClick={report} style={{ minHeight: 46, borderRadius: 10, border: 'none', background: '#DC2626', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', marginTop: 6, fontFamily: 'var(--font-body)' }}>Report</button>
              </div>
            )}
            {menu === 'block' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <b style={{ fontSize: 16 }}>Block {o.name}?</b>
                <span style={{ fontSize: 14, color: '#334155', lineHeight: 1.55 }}>They won&apos;t be able to message you, and you won&apos;t see their cases or replies. They won&apos;t be told. You can unblock them later.</span>
                <button type="button" onClick={block} style={{ minHeight: 46, borderRadius: 10, border: 'none', background: '#DC2626', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Block</button>
              </div>
            )}
            {menu === 'share' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <b style={{ fontSize: 16 }}>Share One of Your Cases</b>
                <span style={{ fontSize: 13, color: MUTE }}>Photos stay inside the case, with faces covered and consent ticked.</span>
                {myCases === null && <span style={{ fontSize: 14, color: MUTE, padding: '10px 0' }}>Loading…</span>}
                {myCases && myCases.length === 0 && (
                  <span style={{ fontSize: 14, color: '#334155', padding: '10px 0' }}>You haven&apos;t posted a case yet. <Link href="/cases/new" style={{ color: BLUE, fontWeight: 700, textDecoration: 'none' }}>Post a Case</Link></span>
                )}
                {(myCases || []).map(c => (
                  <button key={c.id} type="button" disabled={sending} onClick={() => send(c.id)} style={{ minHeight: 48, textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid #F1F5F9', fontSize: 14.5, fontWeight: 600, color: INK, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                    {c.title}{c.status === 'pending' && <span style={{ marginLeft: 6, fontSize: 11.5, color: '#92400E' }}>In Review</span>}
                  </button>
                ))}
              </div>
            )}
            {menu === 'done' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <span style={{ fontSize: 15, color: INK, lineHeight: 1.55 }}>{doneText}</span>
                <button type="button" onClick={() => { setMenu(null); onBack() }} style={{ minHeight: 46, borderRadius: 10, border: 'none', background: BLUE, color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Back to Messages</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
