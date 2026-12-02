// POST /api/app/push-test  "Send a test alert" button in the store app.
// Waits a few seconds first, so the dentist can leave the app and see the
// alert on the lock screen, then reports what happened in plain words.

import { NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { testApp } from '@/lib/fcm'

export const maxDuration = 30

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ status: 'failed', message: 'Sign in first.' }, { status: 401 })
  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: dentist } = await admin.from('dentists').select('id').eq('email', user.email).maybeSingle()
  if (!dentist) return NextResponse.json({ status: 'failed', message: `No dentist profile uses ${user.email}.` }, { status: 404 })
  await new Promise(r => setTimeout(r, 5000))
  return NextResponse.json(await testApp(dentist.id))
}
