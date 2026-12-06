'use client'

// Client pieces for /batch (6 Dec 2026, features dentists will love, round 2).

import { useEffect, useState } from 'react'
import Avatar from '@/components/national/home/Avatar'
import { usePost, ErrLine, btn, primary, field } from '@/components/national/love/LoveButtons'
import type { BatchPerson } from '@/lib/batch'

export function CollegeForm({ college, year, suggestions }: { college: string | null; year: number | null; suggestions: string[] }) {
  const { post, busy, err } = usePost()
  const [editing, setEditing] = useState(!college)
  const [c, setC] = useState(college || '')
  const [y, setY] = useState(year ? String(year) : '')
  const max = new Date().getFullYear() + 6
  const years: number[] = []
  for (let i = max; i >= 1960; i--) years.push(i)

  if (!editing) {
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 15, color: '#0F1923' }}>
          <b>{college}</b>{year ? <span style={{ color: '#475569' }}> · BDS {year}</span> : null}
        </div>
        <button type="button" style={btn} onClick={() => setEditing(true)}>Change</button>
      </div>
    )
  }
  return (
    <form onSubmit={async e => { e.preventDefault(); if (await post('/api/batch/profile', { college: c, year: y })) setEditing(false) }} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <input list="college-list" value={c} onChange={e => setC(e.target.value)} placeholder="Your dental college, e.g. Government Dental College, Mumbai" style={field} maxLength={120} aria-label="Dental college" />
      <datalist id="college-list">{suggestions.map(s => <option key={s} value={s} />)}</datalist>
      <select value={y} onChange={e => setY(e.target.value)} style={field} aria-label="BDS passing-out year">
        <option value="">BDS passing-out year</option>
        {years.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="submit" disabled={busy || c.trim().length < 4} style={{ ...primary, opacity: busy || c.trim().length < 4 ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Find My Batch'}</button>
        {college && <button type="button" style={btn} onClick={() => setEditing(false)}>Cancel</button>}
      </div>
      <ErrLine err={err} />
    </form>
  )
}

export function TeacherBox() {
  const { post, busy, err } = usePost()
  const [q, setQ] = useState('')
  const [people, setPeople] = useState<BatchPerson[]>([])
  const [pick, setPick] = useState<BatchPerson | null>(null)
  const [byName, setByName] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (pick || byName || q.trim().length < 2) return
    const t = setTimeout(() => {
      fetch(`/api/batch/teacher-search?q=${encodeURIComponent(q.trim())}`).then(r => r.json()).then(d => setPeople(d.people || [])).catch(() => {})
    }, 250)
    return () => clearTimeout(t)
  }, [q, pick, byName])

  const reset = () => { setQ(''); setPick(null); setByName(false); setNote(''); setPeople([]) }
  const save = async () => {
    const ok = await post('/api/batch/teacher', pick ? { teacherId: pick.id, note } : { teacherName: q, note })
    if (ok) reset()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #F1F5F9', paddingTop: 10 }}>
      {pick ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Avatar name={pick.name} photo={pick.photo} size={36} />
          <div style={{ flex: 1, fontSize: 14.5, fontWeight: 700 }}>{pick.name}<span style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: '#64748B' }}>{pick.line}</span></div>
          <button type="button" style={btn} onClick={reset}>Change</button>
        </div>
      ) : (
        <input value={q} onChange={e => { setQ(e.target.value); setByName(false) }} placeholder="Search your teacher's name" style={field} maxLength={80} aria-label="Teacher's name" />
      )}
      {!pick && !byName && q.trim().length >= 2 && people.length > 0 && (
        <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
          {people.map(p => (
            <button key={p.id} type="button" onClick={() => setPick(p)} style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '8px 10px', border: 'none', borderBottom: '1px solid #F1F5F9', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body)' }}>
              <Avatar name={p.name} photo={p.photo} size={32} />
              <span style={{ fontSize: 14, fontWeight: 700, color: '#0F1923' }}>{p.name}<span style={{ display: 'block', fontSize: 12, fontWeight: 500, color: '#64748B' }}>{p.line}</span></span>
            </button>
          ))}
        </div>
      )}
      {!pick && !byName && q.trim().length >= 3 && (
        <button type="button" onClick={() => setByName(true)} style={{ ...btn, alignSelf: 'flex-start', minHeight: 34, fontSize: 13 }}>Not on DentistIn? Add “{q.trim()}” by Name</button>
      )}
      {(pick || byName) && (
        <>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="What they taught you (optional), e.g. Taught me endo in final year" style={field} maxLength={200} aria-label="Note" />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy} onClick={save} style={{ ...primary, opacity: busy ? 0.6 : 1 }}>{busy ? 'Saving…' : 'This Teacher Trained Me'}</button>
            <button type="button" style={btn} onClick={reset}>Cancel</button>
          </div>
        </>
      )}
      <ErrLine err={err} />
    </div>
  )
}

export function RemoveTeacher({ id }: { id: string }) {
  const { post, busy } = usePost()
  return <button type="button" disabled={busy} onClick={() => post('/api/batch/teacher', { remove: id })} style={{ border: 'none', background: 'none', color: '#94A3B8', fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-body)' }} aria-label="Remove">Remove</button>
}
