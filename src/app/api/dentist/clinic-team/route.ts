// The signed-in person's clinic team, for "Given To" pickers (enquiry
// tracker, 15 Dec 2026). Team members can only read their own clinic_staff
// row through the database, so this route reads the list with the service
// role after checking who is asking. Returns names and roles only.
import { NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { resolveCurrentDentist } from '@/lib/currentDentist'

export async function GET() {
  const supabase = await createClient()
  const me = await resolveCurrentDentist<{ id: string; name: string | null }>(supabase, 'id, name')
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
  const { data, error } = await db
    .from('clinic_staff')
    .select('id, name, email, role')
    .eq('dentist_id', me.id)
    .eq('status', 'active')
    .order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const team = (data ?? []).map(s => ({
    id: s.id as string,
    name: (s.name as string | null) || String(s.email).split('@')[0],
    role: s.role as string,
  }))
  return NextResponse.json({ owner: { name: me.name }, team })
}
