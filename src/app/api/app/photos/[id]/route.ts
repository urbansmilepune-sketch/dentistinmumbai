// DELETE /api/app/photos/[id]  (React Native app, Dec 2026)
// Remove one clinic gallery photo, through RLS as the dentist.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['associate_dentist'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('gallery_photos').delete().eq('id', id).eq('dentist_id', c.dentist.id).select('id')
  if (error) return fail('Could not delete the photo. Please try again.', 500)
  if (!data?.length) return fail('Photo not found.', 404)
  return NextResponse.json({ ok: true })
}
