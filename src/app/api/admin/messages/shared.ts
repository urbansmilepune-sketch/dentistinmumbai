// Shared request parsing for /api/admin/messages/* (9 Dec 2026).
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  CHANNELS, templateById, resolveAudience, planSends, channelStatus, loadSettings, loadActiveDentists,
  type Audience, type Channel, type MessageTemplate, type DentistRow, type PlannedRow,
} from '@/lib/adminMessages'

export interface Built {
  template: MessageTemplate
  audience: Audience
  fields: Record<string, string>
  channels: Channel[]
  people: DentistRow[]
  plan: PlannedRow[]
  blocked: Record<string, string>
}

function cleanAudience(raw: unknown): Audience {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const list = (v: unknown) => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 5000) as string[] : []
  const mode = ['one', 'all', 'selected', 'filter'].includes(String(a.mode)) ? a.mode as Audience['mode'] : 'filter'
  return {
    mode,
    ids: list(a.ids),
    cities: list(a.cities),
    genders: list(a.genders),
    types: list(a.types).filter(t => ['practising', 'no_clinic', 'student'].includes(t)) as Audience['types'],
    smart: list(a.smart).filter(t => ['incomplete', 'no_reg', 'not_india', 'quiet14'].includes(t)) as Audience['smart'],
  }
}

export async function buildFromBody(db: SupabaseClient, body: Record<string, unknown>): Promise<Built | { error: string }> {
  const template = templateById(String(body.templateId || ''))
  if (!template) return { error: 'Pick a template' }
  const audience = cleanAudience(body.audience)
  if ((audience.mode === 'one' || audience.mode === 'selected') && !audience.ids?.length) return { error: 'Pick at least one dentist' }
  const rawFields = (body.fields && typeof body.fields === 'object' ? body.fields : {}) as Record<string, unknown>
  const fields: Record<string, string> = {}
  for (const f of template.fields) {
    const v = String(rawFields[f.key] ?? '').trim().slice(0, f.long ? 4000 : 300)
    if (!v && !/optional/i.test(f.label)) return { error: `Fill in "${f.label}"` }
    fields[f.key] = v
  }
  const { map } = await loadSettings(db)
  const status = channelStatus(template, map[template.id])
  const asked = (Array.isArray(body.channels) ? body.channels : []).filter((c): c is Channel => CHANNELS.includes(c as Channel))
  const blocked: Record<string, string> = {}
  const channels = asked.filter(c => {
    if (status[c].ok) return true
    blocked[c] = status[c].why
    return false
  })
  if (!channels.length) return { error: asked.length ? `Can't send: ${Object.values(blocked).join('; ')}` : 'Pick at least one channel' }
  const all = await loadActiveDentists(db)
  const people = await resolveAudience(db, audience, all)
  const plan = await planSends(db, template, people, channels)
  return { template, audience, fields, channels, people, plan, blocked }
}

/** Profile views per dentist, last 30 days (only for the monthly template). */
export async function views30(db: SupabaseClient, ids: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  if (!ids.length) return out
  const since = new Date(Date.now() - 30 * 86400000).toISOString()
  for (let from = 0; from < 500000; from += 1000) {
    const { data, error } = await db.from('analytics_events').select('dentist_id')
      .eq('event_type', 'profile_view').gte('created_at', since).order('id').range(from, from + 999)
    if (error) break
    for (const r of (data ?? []) as Array<{ dentist_id: string | null }>) if (r.dentist_id) out[r.dentist_id] = (out[r.dentist_id] ?? 0) + 1
    if (!data || data.length < 1000) break
  }
  return out
}
