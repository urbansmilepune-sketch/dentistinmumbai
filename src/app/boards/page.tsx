import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { loadBoard, parseMonth, previousMonth, monthLabel, type BoardRow, type BoardScope } from '@/lib/boards'

// dentistinindia.in/boards (6 Dec 2026, features dentists will love):
// "Top helpers this month" for the dentist's city, All India and their
// college. Ranked only by how many colleagues they helped (thanks and
// helpful marks), see src/lib/boards.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: { absolute: 'Top Helpers | DentistIn India' },
  robots: { index: false, follow: false },
}

export default async function BoardsPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fboards')
  if (!viewer.is_active) notFound()
  const sp = await searchParams
  const db = adminDb()
  const { data: me } = await db.from('dentists').select('city, college').eq('id', viewer.id).maybeSingle()
  const college = (me as { college?: string | null } | null)?.college || null
  const scopes: { key: BoardScope; label: string }[] = [
    ...(viewer.city ? [{ key: 'city' as const, label: 'My City' }] : []),
    { key: 'india', label: 'All India' },
    ...(college ? [{ key: 'college' as const, label: 'My College' }] : []),
  ]
  const asked = String(sp.scope || '') as BoardScope
  const scope: BoardScope = scopes.some(s => s.key === asked) ? asked : scopes[0].key
  const month = parseMonth(sp.m)
  const board = await loadBoard({ scope, city: viewer.city, college, month, viewerId: viewer.id }, db)
  const prev = previousMonth(month)
  const thisMonth = parseMonth(null)

  const chip = (active: boolean): React.CSSProperties => ({ ...ui.chip(active) })
  const medal = (r: number) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : null)
  const row = (r: BoardRow, mine: boolean, i: number) => (
    <Link key={r.id} href={`/professional/${r.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderTop: i ? '1px solid #E2E8F0' : 'none', textDecoration: 'none', color: '#0F1923', background: mine ? '#EFF6FF' : '#fff' }}>
      <span style={{ width: 30, textAlign: 'center', fontWeight: 800, fontSize: medal(r.rank) ? 20 : 15, color: '#475569', flex: 'none' }}>{medal(r.rank) || r.rank}</span>
      <Avatar name={r.name} photo={r.photo} size={40} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 700, fontSize: 14.5 }}>{r.name}{mine ? ' (You)' : ''}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.line}</span>
      </span>
      <span style={{ textAlign: 'right', flex: 'none' }}>
        <span style={{ display: 'block', fontWeight: 800, fontSize: 16, color: '#92400E' }}>🙏 {r.helped}</span>
        <span style={{ display: 'block', fontSize: 11.5, color: '#64748B' }}>{r.replies} repl{r.replies === 1 ? 'y' : 'ies'}</span>
      </span>
    </Link>
  )
  const href = (s: BoardScope, m: string) => `/boards?scope=${s}${m !== thisMonth ? `&m=${m}` : ''}`

  return (
    <NationalShell>
      <main style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>Top Helpers</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>
            {board.place} · {board.monthLabel}. Ranked only by how many colleagues each dentist helped: thank-yous and helpful marks from other dentists. Never by likes or money.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {scopes.map(s => <Link key={s.key} href={href(s.key, month)} style={chip(s.key === scope)}>{s.label}</Link>)}
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 13.5 }}>
          {month !== thisMonth && <Link href={href(scope, thisMonth)} style={{ color: '#1D4ED8', fontWeight: 700, textDecoration: 'none' }}>This Month</Link>}
          {prev >= '2026-11' && <Link href={href(scope, prev)} style={{ color: '#1D4ED8', fontWeight: 700, textDecoration: 'none' }}>{monthLabel(prev)}</Link>}
        </div>
        {board.rows.length === 0 ? (
          <div style={{ ...ui.card, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
            Nobody on this board yet for {board.monthLabel}. Answer a colleague&apos;s case or question. When they tap Say Thanks or mark your reply helpful, you appear here.
          </div>
        ) : (
          <div style={{ ...ui.card, padding: 0, overflow: 'hidden' }}>
            {board.rows.map((r, i) => row(r, r.id === viewer.id, i))}
            {board.me && (
              <>
                <div style={{ padding: '4px 14px', fontSize: 12, color: '#94A3B8', borderTop: '1px solid #E2E8F0' }}>…</div>
                {row(board.me, true, 1)}
              </>
            )}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 12.5, color: '#64748B', lineHeight: 1.6 }}>
          The board starts fresh on the 1st of every month. Thanks from the same colleague count once.
        </p>
      </main>
    </NationalShell>
  )
}
