'use client'

// Manage Community (6 Dec 2026, mockup screen 6): invite link, join
// requests, reports, members and roles. Admin and moderators only.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Avatar from '@/components/national/home/Avatar'
import type { MemberView, OpenReport, Role } from '@/lib/communities'
import { c } from './styles'

export default function ManagePanel({ communityId, name, slug, inviteLink, stats, pending, reports, members, myRole, meId }: {
  communityId: string; name: string; slug: string; inviteLink: string; stats: { viaLink: number; newToDentistIn: number }
  pending: MemberView[]; reports: OpenReport[]; members: MemberView[]; myRole: Role; meId: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const shareText = `Join ${name} on DentistIn, a community for dentists. Cases, questions and polls, all searchable later: ${inviteLink}`

  async function call(key: string, url: string, body: unknown) {
    setBusy(key); setMsg(null)
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, text: data.error || 'Could not do that.' }); return }
      router.refresh()
    } catch { setMsg({ ok: false, text: 'Network error. Please try again.' }) } finally { setBusy(null) }
  }
  const member = (id: string, action: string) => call(`${id}:${action}`, `/api/communities/${communityId}/members`, { dentistId: id, action })
  const decide = (r: OpenReport, decision: string) => call(`${r.targetId}:${decision}`, `/api/communities/${communityId}/reports`, { kind: r.kind, targetId: r.targetId, decision })

  async function copy() {
    try { await navigator.clipboard.writeText(inviteLink); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* ignore */ }
  }
  async function leave() {
    if (!window.confirm(`Leave ${name}?`)) return
    setBusy('leave')
    const res = await fetch(`/api/communities/${communityId}/leave`, { method: 'POST' }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    setBusy(null)
    if (!res?.ok) { setMsg({ ok: false, text: data.error || 'Could not leave.' }); return }
    router.push('/communities')
  }

  const row: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }
  const small = (danger?: boolean): React.CSSProperties => ({ ...c.btnPlain, color: danger ? '#9A2A1C' : '#0F1923' })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {msg && <p role="alert" style={{ margin: 0, fontWeight: 600, fontSize: 14, color: msg.ok ? '#166534' : '#991B1B' }}>{msg.text}</p>}

      <section style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Invite Link</h2>
        <div style={{ background: '#F4F7FB', borderRadius: 8, padding: 10, fontSize: 13.5, color: '#334155', overflowWrap: 'anywhere' }}>{inviteLink}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" style={{ ...c.btn, background: '#1F8A4C' }}>Share On WhatsApp</a>
          <button type="button" onClick={copy} style={c.btnGhost}>{copied ? 'Copied' : 'Copy Link'}</button>
        </div>
        <p style={{ margin: 0, ...c.muted }}>
          Anyone with this link joins straight away, even if they are new to DentistIn. {stats.viaLink} joined from the link{stats.viaLink ? `, ${stats.newToDentistIn} of them new to DentistIn` : ''}.
        </p>
      </section>

      <section style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Join Requests ({pending.length})</h2>
        {pending.length === 0 && <p style={{ margin: 0, ...c.muted }}>No one is waiting.</p>}
        {pending.map(m => (
          <div key={m.person.id} style={row}>
            <Avatar name={m.person.name} photo={m.person.photo} size={36} />
            <div style={{ flex: 1, minWidth: 150, fontSize: 14 }}><b>{m.person.name}</b>{m.person.verified ? ' · Verified' : m.person.student ? ' · Student' : ''}<div style={{ fontSize: 12.5, color: '#64748B' }}>{m.person.line}</div></div>
            <button type="button" disabled={!!busy} onClick={() => member(m.person.id, 'approve')} style={{ ...c.btn, minHeight: 36, fontSize: 13 }}>Approve</button>
            <button type="button" disabled={!!busy} onClick={() => member(m.person.id, 'decline')} style={small()}>Decline</button>
          </div>
        ))}
      </section>

      <section style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 10, borderColor: reports.length ? '#F0C9C3' : '#E2E8F0' }}>
        <h2 style={{ margin: 0, fontSize: 16, color: reports.length ? '#9A2A1C' : '#0F1923' }}>Reported ({reports.length})</h2>
        {reports.length === 0 && <p style={{ margin: 0, ...c.muted }}>Nothing reported.</p>}
        {reports.map(r => (
          <div key={r.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #EEF1F5', paddingTop: 10 }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>&ldquo;{r.text}&rdquo; by {r.author.name}. Reported by {r.count} member{r.count === 1 ? '' : 's'} ({r.reasons.join(', ')}){r.hidden ? ', so it is hidden until you decide' : ''}.</p>
            <div style={{ ...row, gap: 8 }}>
              <a href={`/c/${slug}/p/${r.postId}`} style={small()}>Open</a>
              <button type="button" disabled={!!busy} onClick={() => decide(r, 'remove')} style={{ ...c.btn, minHeight: 36, fontSize: 13, background: '#9A2A1C' }}>Remove</button>
              <button type="button" disabled={!!busy} onClick={() => decide(r, 'keep')} style={small()}>Keep</button>
              {r.author.id !== meId && <button type="button" disabled={!!busy} onClick={() => decide(r, 'remove_member')} style={small(true)}>Remove Member Too</button>}
            </div>
          </div>
        ))}
        <p style={{ margin: 0, ...c.muted }}>If a report waits more than 48 hours, the DentistIn team looks at it too.</p>
      </section>

      <section style={{ ...c.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Members ({members.length})</h2>
        {members.map(m => (
          <div key={m.person.id} style={row}>
            <Avatar name={m.person.name} photo={m.person.photo} size={34} />
            <div style={{ flex: 1, minWidth: 150, fontSize: 14 }}>
              <b>{m.person.name}</b> {m.role !== 'member' && <span style={c.tag('#E6F0F9', '#0B5A96')}>{m.role === 'admin' ? 'Admin' : 'Moderator'}</span>}
              <div style={{ fontSize: 12.5, color: '#64748B' }}>{m.person.line}</div>
            </div>
            {m.person.id !== meId && m.role !== 'admin' && (
              <div style={{ ...row, gap: 6 }}>
                {myRole === 'admin' && m.role === 'member' && <button type="button" disabled={!!busy} onClick={() => member(m.person.id, 'make_moderator')} style={small()}>Make Moderator</button>}
                {myRole === 'admin' && m.role === 'moderator' && <button type="button" disabled={!!busy} onClick={() => member(m.person.id, 'make_member')} style={small()}>Remove Moderator</button>}
                {myRole === 'admin' && m.role === 'moderator' && <button type="button" disabled={!!busy} onClick={() => { if (window.confirm(`Make ${m.person.name} the admin? You become a moderator.`)) member(m.person.id, 'make_admin') }} style={small()}>Make Admin</button>}
                {(myRole === 'admin' || m.role === 'member') && <button type="button" disabled={!!busy} onClick={() => { if (window.confirm(`Remove ${m.person.name} from ${name}?`)) member(m.person.id, 'remove') }} style={small(true)}>Remove</button>}
              </div>
            )}
          </div>
        ))}
      </section>

      <button type="button" onClick={leave} disabled={!!busy} style={{ ...small(true), alignSelf: 'flex-start', minHeight: 40 }}>Leave Community</button>
    </div>
  )
}
