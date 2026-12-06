'use client'

// "Add A Career First" on /milestones (Milestones part 2, 6 Dec 2026).
// Pick what happened, add a detail and a few words, post. Colleagues who
// follow you (and dentists in your city) see it and can congratulate you.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CAREER_FIRSTS, FIRST_DETAIL_MAX, FIRST_NOTE_MAX, careerFirstTitle } from '@/lib/careerFirsts'
import MilestoneShare from './MilestoneShare'

export default function CareerFirstForm({ today, dentistId, student = false, preset = '' }: { today: string; dentistId: string; student?: boolean; preset?: string }) {
  const router = useRouter()
  const types = student ? [...CAREER_FIRSTS.filter(t => t.students), ...CAREER_FIRSTS.filter(t => !t.students)] : CAREER_FIRSTS
  const [type, setType] = useState(CAREER_FIRSTS.some(t => t.key === preset) ? preset : '')
  const [detail, setDetail] = useState('')
  const [note, setNote] = useState('')
  const [on, setOn] = useState(today)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [posted, setPosted] = useState<{ id: string; title: string } | null>(null)
  const t = CAREER_FIRSTS.find(x => x.key === type)
  const title = t ? careerFirstTitle(type, detail) : null

  async function post(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !title) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/milestones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'first', type, detail, note, occurredOn: on }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(data?.error || 'Could not post. Please try again.'); return }
      setPosted({ id: data.id, title })
      router.refresh()
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  if (posted) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div role="status" style={{ fontSize: 15, fontWeight: 700, color: '#047857' }}>Posted: {posted.title}</div>
        <div style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>Colleagues who follow you can congratulate you now. Put it on your WhatsApp status too.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {posted.id && <MilestoneShare id={posted.id} title={posted.title} dentistId={dentistId} />}
          <button type="button" onClick={() => { setPosted(null); setType(''); setDetail(''); setNote(''); setOn(today) }}
            style={{ minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
            Add Another
          </button>
        </div>
      </div>
    )
  }

  const lbl: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: '#0F1923' }
  const input: React.CSSProperties = { minHeight: 46, border: '1px solid #CBD5E1', borderRadius: 10, padding: '0 12px', fontSize: 15, fontFamily: 'var(--font-body)', color: '#0F1923', background: '#fff', width: '100%', boxSizing: 'border-box' }
  return (
    <form onSubmit={post} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend style={{ ...lbl, marginBottom: 8 }}>What Happened?</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {types.map(x => (
            <button key={x.key} type="button" aria-pressed={type === x.key} onClick={() => { setType(x.key); setErr('') }}
              style={{ minHeight: 44, padding: '0 14px', borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)',
                border: type === x.key ? '1px solid #0B6FB8' : '1px solid #CBD5E1', background: type === x.key ? '#0B6FB8' : '#fff', color: type === x.key ? '#fff' : '#0F1923' }}>
              {x.label}
            </button>
          ))}
        </div>
      </fieldset>
      {t && (
        <>
          {t.detail && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={lbl}>{t.detail}</span>
              <input value={detail} onChange={e => setDetail(e.target.value)} maxLength={FIRST_DETAIL_MAX} style={input} />
            </label>
          )}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={lbl}>When</span>
            <input type="date" value={on} max={today} onChange={e => setOn(e.target.value)} style={input} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={lbl}>Say A Few Words (Optional)</span>
            <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={FIRST_NOTE_MAX} rows={3}
              placeholder="Thank your teachers, family or the colleague who helped"
              style={{ ...input, padding: '10px 12px', lineHeight: 1.45, resize: 'vertical' }} />
          </label>
          <div style={{ background: '#EEF4FB', borderRadius: 12, padding: '10px 12px', fontSize: 14, color: '#0F1923' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#0B6FB8', display: 'block' }}>Your Post</span>
            {title || 'Fill in the details above'}
          </div>
          <button type="submit" disabled={busy || !title}
            style={{ minHeight: 48, borderRadius: 12, border: 'none', background: '#0B6FB8', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', opacity: busy || !title ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
            Post Milestone
          </button>
          <div style={{ fontSize: 12.5, color: '#64748B' }}>Shown on your profile, so patients can see it too. One milestone a day.</div>
        </>
      )}
      {err && <div role="alert" style={{ fontSize: 14, color: '#991B1B' }}>{err}</div>}
    </form>
  )
}
