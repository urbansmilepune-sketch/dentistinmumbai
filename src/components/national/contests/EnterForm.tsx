'use client'
// Contest submission form: pick one of your cases (Case of the Month) or
// upload a photo (Dental Photo of the Month). Gender is optional and only
// used for the female / male lists.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ui } from './styles'

interface Props {
  type: { slug: string; submission: 'case' | 'photo' }
  cases: Array<{ id: string; title: string }>
  genders: Array<{ slug: string; label: string }>
  gender: string | null
}

export default function EnterForm({ type, cases, genders, gender: startGender }: Props) {
  const router = useRouter()
  const [caseId, setCaseId] = useState(cases[0]?.id || '')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [consent, setConsent] = useState(false)
  const [gender, setGender] = useState(startGender || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upload = async (file: File) => {
    setBusy(true); setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const r = await fetch('/api/contests/upload', { method: 'POST', body: fd })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Upload failed.')
      setPhotoUrl(d.url)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const r = await fetch('/api/contests/enter', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: type.slug, caseId, photoUrl, caption, consent, gender: gender || null }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not enter.')
      router.push(`/contests?type=${type.slug}`)
      router.refresh()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }

  const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }
  const input: React.CSSProperties = { minHeight: 46, padding: '0 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 15, fontFamily: 'inherit' }

  return (
    <form onSubmit={submit} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {type.submission === 'case' ? (
        cases.length === 0 ? (
          <p style={ui.sub}>None of your approved cases from this month can enter yet. Post a case this month; once it&apos;s approved you can enter it here.</p>
        ) : (
          <label style={label}>Your case (approved, posted this month)
            <select value={caseId} onChange={e => setCaseId(e.target.value)} style={input}>
              {cases.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
        )
      ) : (
        <>
          <label style={label}>Your photo
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} />
          </label>
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- preview of the Cloudinary upload
            <img src={photoUrl} alt="Your photo" style={{ width: '100%', maxHeight: 300, objectFit: 'cover', borderRadius: 10 }} />
          )}
          <label style={label}>Title
            <input value={caption} maxLength={200} onChange={e => setCaption(e.target.value)} placeholder="For example: Golden hour in the operatory" style={input} />
          </label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.45 }}>
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
            I took this photo, and anyone who can be recognised in it has given consent.
          </label>
        </>
      )}
      <label style={label}>Gender (optional, for the female and male winner lists)
        <select value={gender} onChange={e => setGender(e.target.value)} style={input}>
          <option value="">Choose</option>
          {genders.map(g => <option key={g.slug} value={g.slug}>{g.label}</option>)}
        </select>
      </label>
      {error && <span role="alert" style={{ fontSize: 14, color: '#B91C1C' }}>{error}</span>}
      <button type="submit" disabled={busy || (type.submission === 'case' ? !caseId : !photoUrl || !caption.trim() || !consent)} style={ui.btn}>
        {busy ? 'Please wait…' : 'Enter This Month'}
      </button>
    </form>
  )
}
