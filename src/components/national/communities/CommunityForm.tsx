'use client'

// Start A Community / Edit Community (6 Dec 2026, mockup screen 4).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { c } from './styles'

type Opt = { slug: string; label: string; line?: string }
export interface CommunityFormValues {
  name: string; about: string; rules: string; kind: string; privacy: string; college: string
}

export default function CommunityForm({ kinds, privacy, city, initial, communityId, defaultRules }: {
  kinds: Opt[]; privacy: Opt[]; city: string | null; initial?: CommunityFormValues; communityId?: string; defaultRules: string
}) {
  const router = useRouter()
  const [v, setV] = useState<CommunityFormValues>(initial || { name: '', about: '', rules: defaultRules, kind: 'study_club', privacy: 'ask', college: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const set = <K extends keyof CommunityFormValues>(k: K, val: CommunityFormValues[K]) => { setV(p => ({ ...p, [k]: val })); setSaved(false) }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const res = await fetch(communityId ? `/api/communities/${communityId}` : '/api/communities', {
        method: communityId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...v, city }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Could not save. Please try again.'); return }
      if (communityId) { setSaved(true); router.refresh(); return }
      router.push(`/c/${data.slug}/manage?new=1`)
    } catch {
      setError('Network error. Please try again.')
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>Name
        <input required minLength={4} maxLength={60} value={v.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Pune Endo Study Club" style={c.input} />
      </label>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ ...c.label, marginBottom: 8 }}>What Kind?</legend>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {kinds.map(k => <button key={k.slug} type="button" aria-pressed={v.kind === k.slug} onClick={() => set('kind', k.slug)} style={c.chip(v.kind === k.slug)}>{k.label}</button>)}
        </div>
      </fieldset>

      {v.kind === 'college_batch' && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>College And Batch
          <input maxLength={120} value={v.college} onChange={e => set('college', e.target.value)} placeholder="e.g. BVDU Dental College Pune, BDS 2018" style={c.input} />
        </label>
      )}

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend style={{ ...c.label, marginBottom: 8 }}>Who Can Join?</legend>
        {privacy.map(p => {
          const on = v.privacy === p.slug
          return (
            <label key={p.slug} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 10, border: on ? '2px solid #1877F2' : '1px solid #CBD5E1', cursor: 'pointer', background: on ? '#F0F7FD' : '#fff' }}>
              <input type="radio" name="privacy" checked={on} onChange={() => set('privacy', p.slug)} style={{ marginTop: 3, width: 18, height: 18, accentColor: '#1877F2' }} />
              <span><span style={{ display: 'block', fontWeight: 700, fontSize: 14.5, color: '#0F1923' }}>{p.label}</span><span style={{ fontSize: 13, color: '#475569' }}>{p.line}</span></span>
            </label>
          )
        })}
      </fieldset>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>About (Optional)
        <textarea maxLength={600} value={v.about} onChange={e => set('about', e.target.value)} placeholder="What the community is for, e.g. a monthly case night for endodontists in Pune" style={{ ...c.input, minHeight: 90, resize: 'vertical' }} />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...c.label }}>Community Rules
        <textarea maxLength={600} value={v.rules} onChange={e => set('rules', e.target.value)} style={{ ...c.input, minHeight: 80, resize: 'vertical' }} />
        <span style={{ ...c.muted, fontWeight: 400 }}>Members see these when they join.</span>
      </label>

      <p style={{ margin: 0, background: '#F4F7FB', borderRadius: 10, padding: '10px 12px', fontSize: 13, color: '#334155', lineHeight: 1.5 }}>
        Posts stay inside the community: they never show in the public feed or on Google. Members can share cases, ask questions and run polls. Only you and your moderators can post events.
      </p>
      {error && <p role="alert" style={{ margin: 0, color: '#991B1B', fontWeight: 600, fontSize: 14 }}>{error}</p>}
      {saved && <p role="status" style={{ margin: 0, color: '#166534', fontWeight: 600, fontSize: 14 }}>Saved.</p>}
      <button type="submit" disabled={busy} style={{ ...c.btn, minHeight: 50, opacity: busy ? 0.6 : 1 }}>
        {busy ? 'Saving…' : communityId ? 'Save Changes' : 'Next: Invite Colleagues'}
      </button>
    </form>
  )
}
