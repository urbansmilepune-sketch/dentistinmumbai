'use client'

// "Ask colleagues for an opinion" (1 Dec 2026, build #2 of the plan).
// The owner of a case or an Ask DentistIn answer picks up to 3 colleagues:
// DentistIn dentists by name, or anyone by name + WhatsApp number. Each one
// gets a private link and replies in one tap (src/lib/opinions.ts).
// Also lists who was asked, who opened it, and private replies.

import { useEffect, useRef, useState } from 'react'

type Found = { id: string; name: string; city: string | null; clinic: string | null; photo: string | null; verified: boolean }
type Pick = { key: string; label: string; sub: string; dentistId?: string; name?: string; phone?: string }
export type AskedView = {
  id: string; name: string; member: boolean; status: string
  openedAt: string | null; repliedAt: string | null; privateReply: string | null; publicReply: boolean
}
type Result = { id: string; name: string; member: boolean; status: string; selfSend: string | null; why?: string }

const MAX = 3
const btn: React.CSSProperties = { minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }
const pri: React.CSSProperties = { ...btn, background: '#1D4ED8', borderColor: '#1D4ED8', color: '#fff' }
const wa: React.CSSProperties = { ...btn, background: '#25D366', borderColor: '#25D366', color: '#fff', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }
const input: React.CSSProperties = { width: '100%', minHeight: 44, padding: '0 12px', fontSize: 16, borderRadius: 10, border: '1px solid #CBD5E1', fontFamily: 'var(--font-body)', boxSizing: 'border-box', background: '#fff', color: '#0F1923' }

function statusText(a: AskedView): { text: string; color: string } {
  if (a.repliedAt) return { text: a.publicReply ? 'Replied in the discussion' : 'Replied', color: '#166534' }
  if (a.openedAt) return { text: 'Opened', color: '#1D4ED8' }
  if (a.status === 'sent') return { text: 'Sent on WhatsApp', color: '#475569' }
  if (a.status === 'opted_out') return { text: 'Has turned off DentistIn messages', color: '#92400E' }
  return { text: 'Waiting', color: '#475569' }
}

export default function AskColleagues(props: {
  caseId?: string
  askId?: string
  asked: AskedView[]
  /** Starts open (e.g. no strong evidence found). */
  open?: boolean
  isAsk?: boolean
}) {
  const [open, setOpen] = useState(!!props.open)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [picks, setPicks] = useState<Pick[]>([])
  const [manual, setManual] = useState(false)
  const [mName, setMName] = useState('')
  const [mPhone, setMPhone] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [results, setResults] = useState<Result[] | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    const term = q.trim()
    if (term.length < 2) return
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/colleagues/search?q=${encodeURIComponent(term)}`)
        const data = await res.json().catch(() => ({}))
        setFound(Array.isArray(data?.results) ? data.results : [])
      } catch { setFound([]) }
    }, 250)
  }, [q])

  function add(p: Pick) {
    setErr(null)
    if (picks.length >= MAX) { setErr(`Up to ${MAX} colleagues at a time.`); return }
    if (picks.some(x => x.key === p.key)) return
    setPicks([...picks, p])
  }

  function addManual() {
    const digits = mPhone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '')
    if (mName.trim().length < 2) { setErr('Enter their name.'); return }
    if (!/^[6-9]\d{9}$/.test(digits)) { setErr('Enter a 10-digit Indian WhatsApp number.'); return }
    add({ key: `p:${digits}`, label: mName.trim(), sub: `WhatsApp ${digits.slice(0, 5)} ${digits.slice(5)}`, name: mName.trim(), phone: digits })
    setMName(''); setMPhone(''); setManual(false)
  }

  async function send() {
    if (busy || !picks.length) return
    setBusy(true); setErr(null)
    try {
      const res = await fetch('/api/opinions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: props.caseId, askId: props.askId, note,
          people: picks.map(p => p.dentistId ? { dentistId: p.dentistId } : { name: p.name, phone: p.phone }),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not send. Please try again.'); return }
      setResults(data.requests || [])
      setPicks([]); setNote('')
    } catch {
      setErr('Network error. Please try again.')
    } finally { setBusy(false) }
  }

  return (
    <section id="opinions" style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0, flex: '1 1 240px' }}>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 17, color: '#0F1923', margin: 0 }}>Ask colleagues for an opinion</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
            Pick up to 3 dentists you trust, even if they are not on DentistIn yet. They get a private link on WhatsApp and reply in one tap.
          </p>
        </div>
        {!open && <button type="button" style={pri} onClick={() => setOpen(true)}>Ask colleagues</button>}
      </div>

      {props.asked.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {props.asked.map(a => {
            const s = statusText(a)
            return (
              <div key={a.id} style={{ border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14 }}>
                  <b style={{ minWidth: 0 }}>{a.name}{!a.member && <span style={{ fontWeight: 500, color: '#64748B' }}> · not on DentistIn yet</span>}</b>
                  <span style={{ color: s.color, fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' }}>{s.text}</span>
                </div>
                {a.privateReply && (
                  <p style={{ margin: 0, fontSize: 14.5, color: '#0F1923', background: '#F8FAFC', borderRadius: 8, padding: '8px 10px', whiteSpace: 'pre-wrap' }}>
                    {a.privateReply}
                    <span style={{ display: 'block', fontSize: 11.5, color: '#64748B', marginTop: 4 }}>Private reply, only you can see it</span>
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {results && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10, padding: 12 }}>
          {results.map(r => (
            <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 14 }}>
              <span style={{ minWidth: 0 }}>
                <b>{r.name}</b>{' '}
                {r.status === 'sent' ? '· sent on WhatsApp ✓'
                  : r.status === 'opted_out' ? '· has turned off DentistIn messages'
                  : r.status === 'already' ? '· already asked'
                  : r.member ? '· told in the app. Send the link on WhatsApp too:' : '· send it from your WhatsApp:'}
              </span>
              {r.selfSend && r.status !== 'sent' && (
                <a href={r.selfSend} target="_blank" rel="noopener noreferrer" style={wa}>Send on WhatsApp</a>
              )}
            </div>
          ))}
          <p style={{ margin: 0, fontSize: 12.5, color: '#166534' }}>You&apos;ll get an alert when they reply.</p>
        </div>
      )}

      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {picks.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {picks.map(p => (
                <span key={p.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 6px 6px 12px', borderRadius: 999, background: '#EFF6FF', color: '#1D4ED8', fontSize: 13.5, fontWeight: 700 }}>
                  {p.label}
                  <button type="button" aria-label={`Remove ${p.label}`} onClick={() => setPicks(picks.filter(x => x.key !== p.key))}
                    style={{ width: 28, height: 28, borderRadius: '50%', border: 'none', background: '#DBEAFE', color: '#1D4ED8', cursor: 'pointer', fontWeight: 800 }}>×</button>
                </span>
              ))}
            </div>
          )}

          {picks.length < MAX && (
            <>
              <input aria-label="Search dentists on DentistIn" value={q} onChange={e => { setQ(e.target.value); if (e.target.value.trim().length < 2) setFound([]) }} placeholder="Search dentists on DentistIn by name" style={input} />
              {found.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                  {found.map(f => (
                    <button key={f.id} type="button" onClick={() => { add({ key: `d:${f.id}`, label: f.name, sub: f.city || '', dentistId: f.id }); setQ(''); setFound([]) }}
                      style={{ textAlign: 'left', padding: '10px 12px', border: 'none', borderBottom: '1px solid #F1F5F9', background: '#fff', cursor: 'pointer', fontFamily: 'var(--font-body)', minHeight: 48 }}>
                      <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, color: '#0F1923' }}>{f.name}{f.verified ? ' ✓' : ''}</span>
                      <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{[f.clinic, f.city].filter(Boolean).join(' · ')}</span>
                    </button>
                  ))}
                </div>
              )}
              {!manual ? (
                <button type="button" onClick={() => setManual(true)} style={{ ...btn, alignSelf: 'flex-start' }}>+ Not on DentistIn? Add by WhatsApp number</button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, border: '1px dashed #CBD5E1', borderRadius: 10, padding: 10 }}>
                  <input aria-label="Colleague's name" value={mName} onChange={e => setMName(e.target.value)} maxLength={60} placeholder="Name, e.g. Dr. Kavita Shah" style={input} />
                  <input aria-label="Colleague's WhatsApp number" value={mPhone} onChange={e => setMPhone(e.target.value)} inputMode="tel" maxLength={16} placeholder="WhatsApp number, 10 digits" style={input} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" style={pri} onClick={addManual}>Add</button>
                    <button type="button" style={btn} onClick={() => { setManual(false); setErr(null) }}>Cancel</button>
                  </div>
                  <span style={{ fontSize: 12, color: '#64748B' }}>Only add someone who knows you. We send one message; they can reply STOP.</span>
                </div>
              )}
            </>
          )}

          <input aria-label="Short note (optional)" value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="Short note (optional), e.g. What would you do here?" style={input} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" style={{ ...pri, opacity: picks.length ? 1 : 0.6 }} disabled={busy || !picks.length} onClick={send}>
              {busy ? 'Sending…' : `Ask ${picks.length || ''} colleague${picks.length === 1 ? '' : 's'}`.replace('  ', ' ')}
            </button>
            <button type="button" style={btn} onClick={() => { setOpen(false); setErr(null) }}>Close</button>
          </div>
          {props.isAsk && <span style={{ fontSize: 12.5, color: '#64748B' }}>Your question also goes on the DentistIn feed, so other dentists can answer too.</span>}
          {err && <p role="alert" style={{ margin: 0, fontSize: 13.5, color: '#991B1B', fontWeight: 600 }}>{err}</p>}
        </div>
      )}
    </section>
  )
}
