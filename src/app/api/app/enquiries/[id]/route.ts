// POST /api/app/enquiries/[id] { status: 'new' | 'contacted' | 'closed' }
// Mark an enquiry contacted or closed, like the dashboard's Enquiries page.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

const STATUSES = new Set(['new', 'contacted', 'closed'])

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open enquiries.', 403)
  const b = await request.json().catch(() => null) as { status?: string } | null
  const status = String(b?.status || '')
  if (!STATUSES.has(status)) return fail('Unknown status.', 400)
  const { data, error } = await c.supabase.from('enquiries').update({ status }).eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not update the enquiry. Please try again.', 500)
  if (!data?.length) return fail('Enquiry not found.', 404)
  return NextResponse.json({ ok: true, status })
}
