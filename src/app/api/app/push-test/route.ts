// POST /api/app/push-test  "Send a test alert" button in the store app.
// Waits a few seconds first, so the dentist can leave the app and see the
// alert on the lock screen, then reports what happened in plain words.

import { NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { testApp } from '@/lib/fcm'
import { dentistByEmail, staffByEmail } from '@/lib/appApi'

export const maxDuration = 30

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ status: 'failed', message: 'Sign in first.' }, { status: 401 })
  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const email = user.email.toLowerCase()
  const own = await dentistByEmail(admin, email)
  // A clinic team member tests their own phone (6 Dec 2026).
  const staff = own ? null : await staffByEmail(admin, email)
  if (!own && staff?.status !== 'active') return NextResponse.json({ status: 'failed', message: `No dentist profile uses ${user.email}.` }, { status: 404 })
  await new Promise(r => setTimeout(r, 5000))
  return NextResponse.json(own ? await testApp(own.id, 'owner') : await testApp(staff!.dentistId, { email }))
}
