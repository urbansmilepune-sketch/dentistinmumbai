'use client'

// Mentor pages (6 Dec 2026): Become a Mentor form and Ask to Be Mentored.
import { useState } from 'react'
import { btn, primary, field, usePost, ErrLine } from './LoveButtons'

export function MentorSetup({ topics: allTopics, initial }: {
  topics: { slug: string; label: string }[]
  initial: { topics: string[]; note: string; open: boolean; max: number } | null
}) {
  const [show, setShow] = useState(false)
  const [topics, setTopics] = useState<string[]>(initial?.topics || [])
  const [note, setNote] = useState(initial?.note || '')
  const [max, setMax] = useState(initial?.max || 5)
  const { post, busy, err } = usePost()
  const on = !!initial?.open

  if (!show) {
    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" style={on ? btn : primary} onClick={() => setShow(true)}>{on ? 'Edit My Mentor Profile' : 'Become a Mentor'}</button>
        {on && <button type="button" disabled={busy} style={btn} onClick={() => post('/api/mentors/profile', { topics: initial?.topics, note: initial?.note, max: initial?.max, open: false })}>Pause Mentoring</button>}
        <ErrLine err={err} />
      </div>
    )
  }
  const flip = (s: string) => setTopics(t => (t.includes(s) ? t.filter(x => x !== s) : t.length >= 5 ? t : [...t, s]))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>Topics You Can Help With (up to 5)</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {allTopics.map(t => (
          <button key={t.slug} type="button" onClick={() => flip(t.slug)} aria-pressed={topics.includes(t.slug)}
            style={{ ...btn, minHeight: 34, borderRadius: 999, fontWeight: topics.includes(t.slug) ? 700 : 500, background: topics.includes(t.slug) ? '#1D4ED8' : '#fff', color: topics.includes(t.slug) ? '#fff' : '#0F1923' }}>{t.label}</button>
        ))}
      </div>
      <label style={{ fontWeight: 700, fontSize: 14 }} htmlFor="m-note">A Line for Young Dentists</label>
      <textarea id="m-note" value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="e.g. Happy to help with first implant cases and setting up a clinic" style={{ ...field, minHeight: 64 }} />
      <label style={{ fontWeight: 700, fontSize: 14 }} htmlFor="m-max">Most Mentees at a Time</label>
      <select id="m-max" value={max} onChange={e => setMax(Number(e.target.value))} style={{ ...field, maxWidth: 120 }}>
        {[1, 2, 3, 5, 8, 10].map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy} style={primary} onClick={async () => { if (await post('/api/mentors/profile', { topics, note, max, open: true })) setShow(false) }}>Save</button>
        <button type="button" style={btn} onClick={() => setShow(false)}>Cancel</button>
      </div>
      <ErrLine err={err} />
    </div>
  )
}

export function AskMentor({ mentorId, name, topics }: { mentorId: string; name: string; topics: { slug: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const [intro, setIntro] = useState('')
  const [topic, setTopic] = useState(topics[0]?.slug || '')
  const [sent, setSent] = useState(false)
  const { post, busy, err } = usePost()
  if (sent) return <span style={{ fontSize: 13.5, fontWeight: 700, color: '#166534' }}>✓ Request sent. {name} will get an alert.</span>
  if (!open) return <button type="button" style={primary} onClick={() => setOpen(true)}>Ask to Be My Mentor</button>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      {topics.length > 1 && (
        <select value={topic} onChange={e => setTopic(e.target.value)} aria-label="Topic" style={field}>
          {topics.map(t => <option key={t.slug} value={t.slug}>{t.label}</option>)}
        </select>
      )}
      <textarea value={intro} onChange={e => setIntro(e.target.value)} maxLength={600} aria-label="About You"
        placeholder="Who you are, where you practise or study, and what you want to learn" style={{ ...field, minHeight: 80 }} />
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy || intro.trim().length < 10} style={{ ...primary, opacity: busy || intro.trim().length < 10 ? 0.55 : 1 }}
          onClick={async () => { if (await post('/api/mentors/request', { mentorId, topic, intro })) setSent(true) }}>Send Request</button>
        <button type="button" style={btn} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <ErrLine err={err} />
    </div>
  )
}
