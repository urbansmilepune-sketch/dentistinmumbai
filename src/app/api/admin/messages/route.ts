// Admin > Messages: everything the page needs in one call (9 Dec 2026).
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import {
  TEMPLATES, channelStatus, loadSettings, loadActiveDentists, genderKey, cityName, campaignCounts, SMART_LABEL,
} from '@/lib/adminMessages'
import { dentistTypeOf } from '@/lib/dentistType'
import { setupPct } from '@/lib/setupSteps'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [{ map, tablesReady }, dentists] = await Promise.all([loadSettings(db), loadActiveDentists(db)])

  const templates = TEMPLATES.map(t => ({
    id: t.id, label: t.label, group: t.group, kind: t.kind, hint: t.hint, fields: t.fields,
    whatsapp: t.whatsapp, email: t.email, sms: t.sms,
    settings: map[t.id] ?? { template_id: t.id, whatsapp_live: false, sms_template_id: null },
    status: channelStatus(t, map[t.id]),
  }))

  const count = (key: (d: typeof dentists[number]) => string) => {
    const m: Record<string, number> = {}
    for (const d of dentists) { const k = key(d); m[k] = (m[k] ?? 0) + 1 }
    return m
  }
  const cities = Object.entries(count(d => d.city || '')).filter(([k]) => k)
    .sort((a, b) => b[1] - a[1]).map(([slug, n]) => ({ slug, name: cityName(slug), n }))

  let campaigns: unknown[] = []
  if (tablesReady) {
    const { data } = await db.from('admin_message_campaigns')
      .select('id, created_at, created_by, template_id, template_label, channels, audience_label, kind, recipient_count, cost_estimate, send_after, status, finished_at, is_test')
      .order('created_at', { ascending: false }).limit(40)
    const rows = (data ?? []) as Array<{ id: string }>
    const counts = await campaignCounts(db, rows.map(r => r.id))
    campaigns = rows.map(r => ({ ...r, counts: counts[r.id] ?? {} }))
  }
  const { data: legacy } = await db.from('admin_communications_log')
    .select('id, mode, subject, recipient_count, failed_count, created_at')
    .order('created_at', { ascending: false }).limit(20)

  return NextResponse.json({
    tablesReady,
    templates,
    dentists: dentists.map(d => ({ id: d.id, name: d.name, clinic_name: d.clinic_name, city: d.city })),
    counts: {
      total: dentists.length,
      cities,
      genders: count(d => genderKey(d.gender)),
      types: count(d => dentistTypeOf(d)),
      smart: {
        incomplete: dentists.filter(d => setupPct(d) < 100).length,
        no_reg: dentists.filter(d => !(d.mci_number || '').trim()).length,
        not_india: dentists.filter(d => !d.network_claimed_at).length,
        quiet14: null,
      },
      smartLabels: SMART_LABEL,
    },
    campaigns,
    legacy: legacy ?? [],
  })
}
