'use client'

// "…" menu on a case or a comment (1 Dec 2026, store requirement): report
// the content to the DentistIn team, or block its author. Opens as a bottom
// sheet on phones and a small dialog on desktop.

import { useEffect, useState } from 'react'
import { drName } from '@/lib/dentistName'

interface Props {
  /** POST endpoint taking { reason }. */
  reportUrl: string
  /** What is being reported, for the copy: "comment" or "case". */
  what: 'comment' | 'case'
  authorId: string
  authorName: string | null | undefined
  /** Called after a block went through (hide their content). */
  onBlocked?: (authorId: string) => void
  label?: string
  /** Reload the page after a block (for server-rendered pages). */
  reloadOnBlock?: boolean
}

type Step = 'menu' | 'report' | 'block' | 'reported' | 'blocked'

const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 50, padding: '0 4px', background: 'none', border: 'none', borderBottom: '1px solid #F1F5F9', fontSize: 15, fontWeight: 600, color: '#0F1923', cursor: 'pointer', fontFamily: 'var(--font-body)', textAlign: 'left' }
const primary = (bg: string): React.CSSProperties => ({ minHeight: 46, borderRadius: 10, border: 'none', background: bg, color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'var(--font-body)', width: '100%' })

export default function ContentMenu({ reportUrl, what, authorId, authorName, onBlocked, label, reloadOnBlock }: Props) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('menu')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const name = drName(authorName, 'Dentist')

  useEffect(() => {
    if (!open) return
    function onEsc(e: KeyboardEvent) { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onEsc)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onEsc); document.body.style.overflow = prev }
  }, [open])

  function close() {
    const wasBlocked = step === 'blocked'
    setOpen(false); setStep('menu'); setReason(''); setErr(''); setBusy(false)
    if (wasBlocked) onBlocked?.(authorId)
    if (wasBlocked && reloadOnBlock) window.location.reload()
  }

  async function report(e: React.FormEvent) {
    e.preventDefault()
    if (!reason.trim()) { setErr('Please say what is wrong.'); return }
    setBusy(true); setErr('')
    const res = await fetch(reportUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (!res?.ok || !data?.success) { setErr(data?.error || 'Could not send the report. Please try again.'); return }
    setStep('reported')
  }

  async function block() {
    setBusy(true); setErr('')
    const res = await fetch('/api/dentist-blocks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dentistId: authorId }) }).catch(() => null)
    setBusy(false)
    if (!res?.ok) { setErr('Could not block. Please try again.'); return }
    setStep('blocked')
  }

  return (
    <>
      <button type="button" aria-label={label || `More options for this ${what}`} onClick={() => setOpen(true)}
        style={{ background: 'none', border: 'none', minWidth: 36, minHeight: 32, fontSize: 18, lineHeight: 1, color: '#64748B', cursor: 'pointer', borderRadius: 8 }}>
        ⋯
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={`Options for this ${what}`} className="cm-wrap" style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <style>{`@media (min-width: 640px){.cm-wrap{align-items:center!important}.cm-sheet{border-radius:16px!important;margin:16px}}`}</style>
          <div data-motion onClick={close} style={{ position: 'absolute', inset: 0, background: 'rgba(15,25,35,0.5)', animation: 'dn-fade .2s ease both' }} />
          <div className="cm-sheet" data-motion style={{ animation: 'dn-sheet .28s cubic-bezier(.2,.8,.2,1) both', position: 'relative', width: '100%', maxWidth: 440, background: '#fff', borderRadius: '20px 20px 0 0', padding: '10px 18px calc(22px + env(safe-area-inset-bottom, 0px))', boxShadow: '0 -10px 30px rgba(15,25,35,0.18)' }}>
            <div style={{ width: 40, height: 5, borderRadius: 9, background: '#CBD5E1', margin: '0 auto 10px' }} />

            {step === 'menu' && (
              <>
                <button type="button" style={row} onClick={() => setStep('report')}><span aria-hidden="true" style={{ color: '#B91C1C' }}>⚑</span>Report this {what}</button>
                <button type="button" style={row} onClick={() => setStep('block')}><span aria-hidden="true">⊘</span>Block {name}<span style={{ marginLeft: 'auto', fontSize: 12.5, color: '#64748B', fontWeight: 500 }}>hide all their posts</span></button>
                <button type="button" style={{ ...row, borderBottom: 'none' }} onClick={close}><span aria-hidden="true">✕</span>Cancel</button>
                <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#64748B' }}>Reports go to the DentistIn team and are checked within 24 hours. Blocking is private.</p>
              </>
            )}

            {step === 'report' && (
              <form onSubmit={report} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 17 }}>Report this {what}</h3>
                <label htmlFor="cm-reason" style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>What&apos;s wrong? (spam, abuse, patient privacy, wrong advice…)</label>
                <textarea id="cm-reason" value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={1000} autoFocus
                  style={{ width: '100%', padding: 10, border: '1px solid #CBD5E1', borderRadius: 10, fontSize: 16, fontFamily: 'var(--font-body)', resize: 'vertical' }} />
                {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
                <button type="submit" disabled={busy} style={{ ...primary('#B91C1C'), opacity: busy ? 0.6 : 1 }}>{busy ? 'Sending…' : 'Send Report'}</button>
                <button type="button" onClick={() => setStep('menu')} style={{ ...row, justifyContent: 'center', borderBottom: 'none' }}>Back</button>
              </form>
            )}

            {step === 'block' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 17 }}>Block {name}?</h3>
                <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.55 }}>You won&apos;t see their cases, posts or comments, and you stop following each other. They aren&apos;t told. Unblock any time in Account settings.</p>
                {err && <div role="alert" style={{ fontSize: 13, color: '#991B1B' }}>{err}</div>}
                <button type="button" onClick={block} disabled={busy} style={{ ...primary('#0F1923'), opacity: busy ? 0.6 : 1 }}>{busy ? 'Blocking…' : `Block ${name}`}</button>
                <button type="button" onClick={() => setStep('menu')} style={{ ...row, justifyContent: 'center', borderBottom: 'none' }}>Back</button>
              </div>
            )}

            {(step === 'reported' || step === 'blocked') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 17 }}>{step === 'reported' ? 'Thanks, report sent' : `${name} is blocked`}</h3>
                <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>{step === 'reported' ? 'Our team will check it within 24 hours.' : 'Their posts are now hidden for you.'}</p>
                <button type="button" onClick={close} style={primary('#1D4ED8')}>Done</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
