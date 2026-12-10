'use client'

// Admin > Clinic Access Log (9 Dec 2026): every time someone at dentistIN
// opened a dentist's clinic panel, why, in which mode, for how long, and
// what was saved. See src/lib/adminView.ts.

import { Fragment, useCallback, useEffect, useState } from 'react'
import { C, card, h2, sub, Loading, ErrorBox } from './ceoUi'

type Row = {
  id: string; admin: string; dentistId: string; dentist: string; reason: string; mode: string
  openedAt: string; enteredAt: string | null; endedAt: string | null; saves: number
  events: { at: string; kind: string; detail: string | null }[]
}

const when = (v: string) => new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
function inside(r: Row): string {
  if (!r.enteredAt) return 'Not opened'
  const end = r.endedAt ? new Date(r.endedAt).getTime() : Math.min(Date.now(), new Date(r.enteredAt).getTime() + 30 * 60000)
  const mins = Math.max(1, Math.round((end - new Date(r.enteredAt).getTime()) / 60000))
  return `${mins} min${r.endedAt ? '' : ' (no Exit)'}`
}
const KIND: Record<string, string> = { enter: 'Opened', mode: 'Mode', save: 'Saved', exit: 'Left' }

export default function ClinicAccessTab() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(() => {
    setErr(null)
    fetch('/api/admin/clinic-access').then(async r => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Could not load the log.')
      setRows(j.rows)
    }).catch(e => setErr(e.message))
  }, [])
  useEffect(() => { load() }, [load])

  if (err) return <ErrorBox msg={err} retry={load} />
  if (!rows) return <Loading what="the Clinic Access Log" />
  const th: React.CSSProperties = { padding: '10px', textAlign: 'left', color: C.muted, fontWeight: 600, fontSize: 12 }
  const td: React.CSSProperties = { padding: '10px', borderTop: `1px solid ${C.track}`, fontSize: 13, verticalAlign: 'top' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section style={card}>
        <h2 style={h2}>Clinic Access Log</h2>
        <p style={sub}>Every time someone at dentistIN opened a dentist&apos;s clinic panel. Only the owner admin can open one, from the dentist&apos;s page (Open Their Clinic Panel). Entries cannot be edited here.</p>
        {rows.length === 0 ? (
          <div style={{ color: C.faint, fontSize: 14, padding: '12px 0' }}>No clinic panel has been opened yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
              <thead><tr><th style={th}>When</th><th style={th}>Who</th><th style={th}>Dentist</th><th style={th}>Reason</th><th style={th}>Mode</th><th style={th}>Time Inside</th><th style={th}>Changes</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <Fragment key={r.id}>
                    <tr>
                      <td style={td}>{when(r.openedAt)}</td>
                      <td style={td}>{r.admin}</td>
                      <td style={td}><a href={`/admin/dentists/${r.dentistId}`} style={{ color: C.blue, fontWeight: 600 }}>{r.dentist}</a></td>
                      <td style={td}>{r.reason}</td>
                      <td style={{ ...td, fontWeight: 700, color: r.mode === 'Edit' ? C.orangeText : C.text }}>{r.mode}</td>
                      <td style={td}>{inside(r)}</td>
                      <td style={td}>
                        {r.saves === 0 && r.events.length <= 2 ? 'None' : (
                          <button type="button" onClick={() => setOpenId(openId === r.id ? null : r.id)} style={{ background: 'none', border: 'none', color: C.blue, fontWeight: 600, cursor: 'pointer', padding: 0, fontSize: 13, fontFamily: 'inherit' }}>
                            {r.saves} {r.saves === 1 ? 'change' : 'changes'} {openId === r.id ? '▴' : '›'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {openId === r.id && (
                      <tr>
                        <td colSpan={7} style={{ ...td, background: C.soft }}>
                          {r.events.map((e, i) => (
                            <div key={i} style={{ display: 'flex', gap: 12, padding: '4px 0', fontSize: 13 }}>
                              <span style={{ color: C.faint, minWidth: 120 }}>{when(e.at)}</span>
                              <b style={{ minWidth: 60 }}>{KIND[e.kind] ?? e.kind}</b>
                              <span style={{ color: C.muted }}>{e.kind === 'mode' ? (e.detail === 'edit' ? 'Switched to Edit' : 'Switched to View Only') : (e.detail || '')}</span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ ...sub, marginTop: 12 }}>Changes list what was saved (which screen or table), not the old and new values.</p>
      </section>
    </div>
  )
}
