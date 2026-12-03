// POST /api/app/recalls/[id] { action: 'done' | 'cancel' | 'date', date? }
// The dashboard Recalls page's buttons: mark done, cancel, or change the due
// date. Through RLS as the dentist, scoped to the dentist's id.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as { action?: string; date?: string } | null
  let patch: Record<string, unknown>
  if (b?.action === 'done') patch = { status: 'completed' }
  else if (b?.action === 'cancel') patch = { status: 'cancelled' }
  else if (b?.action === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) patch = { due_date: b.date, status: 'pending' }
  else return fail('Unknown action.', 400)
  const { data, error } = await c.supabase.from('recall_reminders').update(patch).eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not update the reminder. Please try again.', 500)
  if (!data?.length) return fail('Reminder not found.', 404)
  return NextResponse.json({ ok: true })
}
