'use client'

// Admin "Contests" tab (5 Dec 2026): this month's entries by verified likes,
// and the Clinical Excellence pick per list. DentistIn (the company) makes
// this pick for now, against the public criteria below. Later a dentist
// jury (25+ cases and 500+ followers) takes over, once 5 dentists qualify.
// A juror never judges their own entry. Contests are still off
// (CONTESTS_ENABLED) until Ashish approves.

import { useCallback, useEffect, useMemo, useState } from 'react'

type Entry = {
  id: string; rank: number; likes: number; title: string; name: string; city: string | null
  department: string | null; gender: string | null; student: boolean; followers: number; href: string
}
type Contest = { id: string; type: string; month: string; tracks: string[]; awards: Array<{ track: string; entry_id: string; reason: string | null }>; entries: Entry[] }

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }
const btn: React.CSSProperties = { minHeight: 36, padding: '0 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid #CBD5E1', background: '#fff', color: '#0F1923' }
const LABEL: Record<string, string> = { national: 'All India', endo: 'Endo', prostho: 'Prostho', ortho: 'Ortho', implant: 'Implant', female: 'Female', male: 'Male', student: 'Students' }

function inTrack(e: Entry, track: string): boolean {
  if (track === 'national') return true
  if (track.startsWith('city:')) return e.city === track.slice(5)
  if (track === 'female' || track === 'male') return e.gender === track
  if (track === 'student') return e.student
  return e.department === track
}

export default function ContestsTab() {
  const [contests, setContests] = useState<Contest[]>([])
  const [criteria, setCriteria] = useState<string[]>([])
  const [ready, setReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pick, setPick] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/contests')
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not load')
      setReady(data.ready !== false)
      setContests(data.contests || [])
      setCriteria(data.criteria || [])
      setError(null)
    } catch (e) { setError((e as Error).message) } finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let live = true
    fetch('/api/admin/contests')
      .then(async res => {
        const data = await res.json()
        if (!res.ok) throw new Error(data?.error || 'Could not load')
        if (!live) return
        setReady(data.ready !== false)
        setContests(data.contests || [])
        setCriteria(data.criteria || [])
      })
      .catch(e => { if (live) setError((e as Error).message) })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])

  async function post(body: Record<string, unknown>) {
    setBusy(true)
    try {
      const res = await fetch('/api/admin/contests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Could not save')
      setReason('')
      await load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 860 }}>
      <h2 style={{ margin: 0, fontSize: 20 }}>Contests</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
        Popular Winner is automatic: most verified likes among entries whose dentist has 100 followers. Clinical Excellence is picked here by DentistIn, one per list.
        Later a dentist jury (25+ approved cases and 500+ followers) takes over once 5 dentists qualify; nobody judges their own entry.
      </p>
      {criteria.length > 0 && (
        <div style={{ ...card, background: '#F0F7FD', borderColor: '#D9EDFB' }}>
          <b style={{ fontSize: 14 }}>Clinical Excellence criteria (public)</b>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.5 }}>{criteria.map(c => <li key={c}>{c}</li>)}</ol>
        </div>
      )}
      {!ready && <div style={{ ...card, background: '#FEF3C7' }}>Run contests/1 and contests/2 SQL in Supabase first.</div>}
      {error && <div style={{ ...card, background: '#FEE2E2', color: '#991B1B' }}>{error}</div>}
      {loading ? <div style={card}>Loading…</div> : contests.map(c => (
        <ContestBlock key={c.id} c={c} track={pick[c.id] || 'national'} setTrack={t => setPick(p => ({ ...p, [c.id]: t }))}
          reason={reason} setReason={setReason} busy={busy}
          onPick={entryId => post({ contestId: c.id, entryId, track: pick[c.id] || 'national', reason })}
          onClear={() => post({ contestId: c.id, track: pick[c.id] || 'national', action: 'clear' })} />
      ))}
    </div>
  )
}

function ContestBlock({ c, track, setTrack, reason, setReason, busy, onPick, onClear }: {
  c: Contest; track: string; setTrack: (t: string) => void; reason: string; setReason: (r: string) => void
  busy: boolean; onPick: (entryId: string) => void; onClear: () => void
}) {
  const cities = useMemo(() => [...new Set(c.entries.map(e => e.city).filter(Boolean) as string[])].sort(), [c.entries])
  const options = [...c.tracks.filter(t => t !== 'city'), ...(c.tracks.includes('city') ? cities.map(x => `city:${x}`) : [])]
  const list = c.entries.filter(e => inTrack(e, track))
  const award = c.awards.find(a => a.track === track)
  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <b style={{ fontSize: 16 }}>{c.type} · {c.month}</b>
        <select value={track} onChange={e => setTrack(e.target.value)} style={{ minHeight: 36, borderRadius: 8, border: '1px solid #CBD5E1', padding: '0 8px', fontFamily: 'inherit' }} aria-label="List">
          {options.map(t => <option key={t} value={t}>{t.startsWith('city:') ? t.slice(5) : (LABEL[t] || t)}</option>)}
        </select>
      </div>
      {award ? (
        <div style={{ fontSize: 13.5, color: '#166534', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          Clinical Excellence: {c.entries.find(e => e.id === award.entry_id)?.title || 'picked'}{award.reason ? ` · “${award.reason}”` : ''}
          <button type="button" style={{ ...btn, color: '#B91C1C' }} disabled={busy} onClick={onClear}>Remove Pick</button>
        </div>
      ) : <span style={{ fontSize: 13.5, color: '#475569' }}>No Clinical Excellence pick for this list yet.</span>}
      <input value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="One line on why (shown publicly), optional"
        style={{ minHeight: 38, borderRadius: 8, border: '1px solid #CBD5E1', padding: '0 10px', fontFamily: 'inherit', fontSize: 14 }} />
      {list.length === 0 ? <span style={{ fontSize: 13.5 }}>No entries in this list.</span> : list.map((e, i) => (
        <div key={e.id} style={{ display: 'grid', gridTemplateColumns: '28px minmax(0,1fr) 60px auto', gap: 8, alignItems: 'center', fontSize: 13.5, borderTop: '1px solid #F1F5F9', paddingTop: 6 }}>
          <b>{i + 1}</b>
          <span style={{ minWidth: 0 }}>
            <a href={`https://dentistinindia.in${e.href}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: '#0F1923' }}>{e.title}</a>
            <span style={{ color: '#475569' }}> · {e.name}{e.followers < 100 ? ` · ${e.followers}/100 followers` : ''}</span>
          </span>
          <span style={{ textAlign: 'right' }}>{e.likes} likes</span>
          <button type="button" style={btn} disabled={busy || award?.entry_id === e.id} onClick={() => onPick(e.id)}>{award?.entry_id === e.id ? 'Picked' : 'Pick'}</button>
        </div>
      ))}
    </div>
  )
}
