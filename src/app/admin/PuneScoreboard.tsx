'use client'

// "Win Pune" scoreboard at the top of Admin > CEO Home (24 Dec 2026).
// Mockup approved by Ashish 24 Dec 2026: https://claude.ai/artifact/A27hvdUvsJydoTWi37KSha
// Data: /api/admin/ceo?view=pune (loadPuneScoreboard in src/lib/adminCeo.ts).

import { useCallback, useEffect, useState } from 'react'
import type { PuneScoreboard as Data } from '@/lib/adminCeo'
import { C, num } from './ceoUi'

function Goal({ label, n, goal, note, color }: { label: string; n: number; goal: number; note: string; color: string }) {
  const w = goal > 0 ? Math.min(100, (n / goal) * 100) : 0
  return (
    <div style={{ background: '#1E293B', borderRadius: 12, padding: 18, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <span style={{ fontSize: 14, fontWeight: 700, color: '#E2E8F0' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{num(n)}</span>
        <span style={{ fontSize: 16, color: '#CBD5E1' }}>of {num(goal)}</span>
      </div>
      <div style={{ height: 10, borderRadius: 5, background: '#334155', overflow: 'hidden' }} aria-hidden="true">
        <div style={{ width: `${w}%`, minWidth: n > 0 ? 6 : 0, height: '100%', background: color }} />
      </div>
      <span style={{ fontSize: 13, color: '#CBD5E1', lineHeight: 1.45 }}>{note}</span>
    </div>
  )
}

export default function PuneScoreboard() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)

  const load = useCallback(() => {
    fetch('/api/admin/ceo?view=pune', { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error(); setData(await r.json()) })
      .catch(() => setError(true))
  }, [])
  useEffect(() => { load() }, [load])

  const since = data ? new Date(data.diksha.since + 'T00:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : ''

  return (
    <section aria-label="Win Pune scoreboard" style={{ background: C.navy, color: '#fff', borderRadius: 18, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Win Pune · Scoreboard</h2>
        <span style={{ fontSize: 13, color: '#CBD5E1' }}>Goal date 31 Mar 2027</span>
      </div>

      {error && (
        <div style={{ fontSize: 14, color: '#CBD5E1' }}>
          Could not load the Pune numbers. <button onClick={() => { setError(false); load() }} style={{ background: 'none', border: 0, color: '#93C5FD', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, minHeight: 44 }}>Try Again</button>
        </div>
      )}
      {!data && !error && <div style={{ fontSize: 14, color: '#CBD5E1' }}>Loading the Pune numbers…</div>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            <Goal label="Patient Reviews" n={data.reviews.n} goal={data.reviews.goal} color={C.blue}
              note="Approved patient reviews on Pune dentists." />
            <Goal label="Clinics Getting Bookings" n={data.clinicsBooked.n} goal={data.clinicsBooked.goal} color={C.blue}
              note="Pune clinics with at least 1 booking in the last 30 days." />
            <Goal label="Signed In After Diksha's Message" n={data.diksha.signedIn} goal={data.diksha.total} color={C.orange}
              note={`Dentists on Diksha's list who used the app, clinic dashboard or India site since ${since}. New sign-ups with code DIKSHA: ${num(data.diksha.newSignups)}.`} />
          </div>
          {data.diksha.waiting.length > 0 && (
            <div>
              <button onClick={() => setOpen(o => !o)} aria-expanded={open}
                style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 8, background: '#fff', color: C.navy, fontWeight: 700, fontSize: 14, border: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
                {open ? 'Hide List' : `See Who Has Not Signed In Yet (${num(data.diksha.waiting.length)})`}
              </button>
              {open && (
                <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8 }}>
                  {data.diksha.waiting.map(d => (
                    <li key={d.id}>
                      <a href={`/admin/dentists/${d.id}`} style={{ display: 'block', padding: '10px 12px', borderRadius: 10, background: '#1E293B', color: '#fff', textDecoration: 'none', fontSize: 14 }}>
                        <span style={{ display: 'block', fontWeight: 600 }}>{d.name}</span>
                        {d.clinic && <span style={{ display: 'block', fontSize: 12, color: '#CBD5E1', marginTop: 2 }}>{d.clinic}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
