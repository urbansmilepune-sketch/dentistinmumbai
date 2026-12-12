'use client'

// College ID check for students (12 Dec 2026): confirm the college (pick a
// suggestion or type a new one, which is added to the list) and upload a
// photo of the college ID card. Only our team sees the card.

import { useEffect, useState } from 'react'

type Info = { ready: boolean; status: 'none' | 'pending' | 'approved' | 'rejected'; verified: boolean; note: string; college: string }

const input: React.CSSProperties = { minHeight: 46, padding: '8px 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #CBD5E1', fontFamily: 'var(--font-body)', width: '100%', background: '#fff' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, padding: '0 20px', borderRadius: 10, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 16, border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }

export default function StudentIdBox({ initial, next }: { initial: Info; next?: string }) {
  const [info, setInfo] = useState(initial)
  const [college, setCollege] = useState(initial.college)
  const [sugg, setSugg] = useState<Array<{ id: string; name: string }>>([])
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    const q = college.trim()
    if (q.length < 3) return
    const t = setTimeout(() => {
      fetch(`/api/colleges?q=${encodeURIComponent(q)}`).then(r => r.json()).then(d => setSugg(Array.isArray(d.colleges) ? d.colleges : [])).catch(() => {})
    }, 250)
    return () => clearTimeout(t)
  }, [college])

  if (!info.ready) return <p style={{ margin: 0, fontSize: 15, color: '#334155' }}>The college ID check opens soon.</p>
  if (info.verified) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 800, fontSize: 17, color: '#1877F2' }}>✓ Verified Student</div>
        <p style={{ margin: 0, fontSize: 15, color: '#334155' }}>We checked your college ID{info.college ? ` for ${info.college}` : ''}.</p>
        {next && <a href={next} style={{ ...btn, alignSelf: 'flex-start', textDecoration: 'none' }}>Continue</a>}
      </div>
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!file) { setErr('Add a photo of your college ID card.'); return }
    if (college.trim().length < 4) { setErr('Type your college name.'); return }
    setBusy(true); setErr(null)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('college', college.trim())
      const res = await fetch('/api/student-id', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) { setErr(data.error || 'Could not upload. Please try again.'); return }
      setInfo(data.info)
      setFile(null)
    } catch { setErr('Network error. Please try again.') } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {info.status === 'pending' && (
        <div style={{ background: '#FFF4EC', border: '1px solid #FBD5B5', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: '#9A3412' }}>
          <b>Waiting for our check.</b> We usually check college IDs within a day. You can upload a clearer photo below if you like.
        </div>
      )}
      {info.status === 'rejected' && info.note && (
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: '#991B1B' }}>
          <b>Please upload again.</b> {info.note}
        </div>
      )}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 700, color: '#334155' }}>
        Your Dental College
        <input list="college-list" value={college} onChange={e => setCollege(e.target.value)} maxLength={120} placeholder="Start typing, e.g. Government Dental College, Mumbai" style={input} />
        <datalist id="college-list">{sugg.map(s => <option key={s.id} value={s.name} />)}</datalist>
        <span style={{ fontWeight: 400, color: '#64748B' }}>Pick it from the list if it shows. If not, type the full name and we add it.</span>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 700, color: '#334155' }}>
        Photo of Your College ID Card
        <input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] || null)} style={{ fontSize: 15 }} />
        <span style={{ fontWeight: 400, color: '#64748B' }}>Front of the card, with your name and college readable. Only our team sees it. It never shows on your profile.</span>
      </label>
      {err && <div role="alert" style={{ fontSize: 14, color: '#B91C1C', fontWeight: 600 }}>{err}</div>}
      <button type="submit" disabled={busy} style={btn}>{busy ? 'Uploading…' : info.status === 'pending' ? 'Upload Again' : 'Send for Checking'}</button>
    </form>
  )
}
