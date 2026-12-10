// POST /api/me/ping { surface: 'clinic' | 'india', path, seconds, newPage }
// Website heartbeat for the CEO admin (9 Dec 2026): who is online now, minutes
// on the website, and which pages dentists open. Sent by <PresencePing /> once
// per page and every 60 seconds while the tab is visible. The acting dentist
// comes from the session, never from the body. Always answers 200.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { serviceClient } from '@/lib/adminAuth'
import { pageKey, recordPresence, type Surface } from '@/lib/presence'
import { adminViewMessagesOff } from '@/lib/adminView'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    // An admin inside a clinic panel is not the dentist being active.
    if (await adminViewMessagesOff()) return NextResponse.json({ ok: false })
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.email) return NextResponse.json({ ok: false })

    const body = await request.json().catch(() => ({}))
    const surface: Surface = body?.surface === 'india' ? 'india' : 'clinic'
    const db = serviceClient()

    // Owner by email (oldest profile if branches share it); on the clinic
    // dashboard a team member counts for the dentist they work for.
    let dentistId: string | null = null
    const { data: own } = await db.from('dentists').select('id').eq('email', user.email)
      .order('created_at', { ascending: true }).limit(1)
    dentistId = own?.[0]?.id ?? null
    if (!dentistId && surface === 'clinic') {
      const { data: staff } = await db.from('clinic_staff').select('dentist_id')
        .ilike('email', user.email).eq('status', 'active').maybeSingle()
      dentistId = staff?.dentist_id ?? null
    }
    if (!dentistId) return NextResponse.json({ ok: false })

    await recordPresence(db, dentistId, {
      surface,
      page: pageKey(surface, body?.path),
      seconds: Number(body?.seconds) || 0,
      newPage: body?.newPage === true,
    })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false })
  }
}
