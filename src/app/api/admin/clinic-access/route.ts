// GET /api/admin/clinic-access — the Clinic Access Log (9 Dec 2026): every
// time an admin opened a dentist's clinic panel, with its events (mode
// switches, saves, exit). Latest 200. Admins only. See src/lib/adminView.ts.
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: rows, error } = await db.from('admin_clinic_access')
    .select('id, admin_email, dentist_id, reason, mode, created_at, entered_at, ended_at')
    .order('created_at', { ascending: false }).limit(200)
  if (error) return NextResponse.json({ error: 'The Clinic Access Log is not set up yet. Run clinic-panel/1-run-in-supabase.sql in Supabase.' }, { status: 500 })

  const list = rows ?? []
  const ids = list.map(r => r.id)
  const dentistIds = [...new Set(list.map(r => r.dentist_id))]
  const [{ data: events }, { data: dentists }] = await Promise.all([
    ids.length ? db.from('admin_clinic_access_events').select('access_id, at, kind, detail').in('access_id', ids).order('at', { ascending: true }).limit(5000) : Promise.resolve({ data: [] as { access_id: string; at: string; kind: string; detail: string | null }[] }),
    dentistIds.length ? db.from('dentists').select('id, name').in('id', dentistIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ])
  const names = new Map((dentists ?? []).map(d => [d.id, d.name as string]))
  const byAccess = new Map<string, { at: string; kind: string; detail: string | null }[]>()
  for (const e of events ?? []) {
    const arr = byAccess.get(e.access_id) ?? []
    arr.push({ at: e.at, kind: e.kind, detail: e.detail })
    byAccess.set(e.access_id, arr)
  }
  return NextResponse.json({
    rows: list.map(r => {
      const ev = byAccess.get(r.id) ?? []
      const usedEdit = ev.some(e => e.kind === 'mode' && e.detail === 'edit') || r.mode === 'edit'
      return {
        id: r.id,
        admin: r.admin_email,
        dentistId: r.dentist_id,
        dentist: names.get(r.dentist_id) ?? 'Removed dentist',
        reason: r.reason,
        mode: usedEdit ? 'Edit' : 'View Only',
        openedAt: r.created_at,
        enteredAt: r.entered_at,
        endedAt: r.ended_at,
        saves: ev.filter(e => e.kind === 'save').length,
        events: ev,
      }
    }),
  })
}
