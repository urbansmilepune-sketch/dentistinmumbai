// POST /api/app/bills/[id] { status: 'paid' | 'pending', method? }
// Mark a bill paid (or back to unpaid) from the app, the same update the
// dashboard's Billing page makes, through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

const METHODS = new Set(['cash', 'upi', 'card', 'bank', 'other'])

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const b = await request.json().catch(() => null) as { status?: string; method?: string } | null
  const status = b?.status === 'paid' ? 'paid' : b?.status === 'pending' ? 'pending' : null
  if (!status) return fail('Unknown status.', 400)
  const patch: Record<string, unknown> = { payment_status: status }
  if (status === 'paid' && b?.method && METHODS.has(b.method)) patch.payment_method = b.method
  const { data, error } = await c.supabase.from('invoices').update(patch).eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not update the bill. Please try again.', 500)
  if (!data?.length) return fail('Bill not found.', 404)
  return NextResponse.json({ ok: true, status })
}
