// Admin > Messages > Templates: mark a WhatsApp template approved by Meta,
// save an SMS DLT template id (9 Dec 2026).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { templateById } from '@/lib/adminMessages'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const t = templateById(String(body.templateId || ''))
  if (!t) return NextResponse.json({ error: 'Unknown template' }, { status: 400 })
  const sms = String(body.smsTemplateId ?? '').trim().slice(0, 64)
  const { error } = await db.from('admin_message_template_settings').upsert({
    template_id: t.id,
    whatsapp_live: !!body.whatsappLive && !!t.whatsapp,
    sms_template_id: t.sms && sms ? sms : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'template_id' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
