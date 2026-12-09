/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows with joined columns */
// Settings › Tags (Tag Colleagues, 9 Dec 2026).
// GET  → { settings, waiting, stopped }: Who Can Tag Me, Tag Alerts,
//        Review Tags First, tags waiting for approval, people stopped.
// POST { who } (all | follow | none), { key: 'push_tags' | 'tag_review', on }
//      or { allow: taggerId } to let a stopped dentist tag again.
// Settings live in dentists.network_alert_prefs next to the alert switches.
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, getViewerDentist } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { loadTaggedIn, readTagSettings } from '@/lib/tags'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const db = adminDb()
  const [{ data: me }, tagged, stopsRes] = await Promise.all([
    db.from('dentists').select('network_alert_prefs').eq('id', viewer.id).maybeSingle(),
    loadTaggedIn(db, viewer.id, { own: true, limit: 60 }),
    db.from('dentist_tag_blocks').select('tagger_id, dentists!dentist_tag_blocks_tagger_id_fkey(name, slug)').eq('dentist_id', viewer.id).limit(200),
  ])
  const stopped = ((stopsRes.error ? [] : stopsRes.data) || []).map((r: any) => ({ id: r.tagger_id as string, name: drName(r.dentists?.name, 'A dentist'), slug: (r.dentists?.slug || '') as string }))
  return NextResponse.json({
    ready: !stopsRes.error,
    settings: readTagSettings((me as any)?.network_alert_prefs),
    waiting: tagged.filter(t => t.pending),
    tagged: tagged.filter(t => !t.pending),
    stopped,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const viewer = await getViewerDentist()
  if (!viewer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const json = await request.json().catch(() => null) as { who?: string; key?: string; on?: boolean; allow?: string } | null
  const db = adminDb()

  if (typeof json?.allow === 'string') {
    const { error } = await db.from('dentist_tag_blocks').delete().eq('dentist_id', viewer.id).eq('tagger_id', json.allow)
    if (error) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  const { data, error } = await db.from('dentists').select('network_alert_prefs').eq('id', viewer.id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Tag settings open soon.' }, { status: 503 })
  const prefs = { ...(((data as any)?.network_alert_prefs as Record<string, unknown>) || {}) }
  if (json?.who === 'all' || json?.who === 'follow' || json?.who === 'none') prefs.tag_who = json.who
  else if ((json?.key === 'push_tags' || json?.key === 'tag_review') && typeof json.on === 'boolean') prefs[json.key] = json.on
  else return NextResponse.json({ error: 'Unknown setting.' }, { status: 400 })
  const { error: upErr } = await db.from('dentists').update({ network_alert_prefs: prefs }).eq('id', viewer.id)
  if (upErr) return NextResponse.json({ error: 'Could not save. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true, settings: readTagSettings(prefs) })
}
