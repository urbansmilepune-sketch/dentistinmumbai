// GET /api/app/leaflets?lang=en  (React Native app, 7 Dec 2026): Patient
// Leaflets, as on Dashboard > Patient Leaflets: every aftercare sheet in the
// chosen language with the clinic's own edits, as WhatsApp-ready text.
// Owner and clinic team members (same as the website's getClinicOwner).
import { NextRequest, NextResponse } from 'next/server'
import { appMember, serviceDb } from '@/lib/appApi'
import { LEAFLETS, LEAFLET_LANGS, isLeafletLang, leafletMessage, leafletText, savedKey, type LeafletLangCode } from '@/lib/leaflets'
import { loadLeafletClinic, loadSavedLeaflets } from '@/lib/leafletsServer'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const member = await appMember(request, db)
  if (!member) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const raw = request.nextUrl.searchParams.get('lang') || 'en'
  const lang: LeafletLangCode = isLeafletLang(raw) ? raw : 'en'
  const [clinic, { saved }] = await Promise.all([loadLeafletClinic(member.id, db), loadSavedLeaflets(member.id, db)])
  const c = { name: clinic?.name || 'Your Clinic', phone: clinic?.phone ?? null }
  const sheets = LEAFLETS.map(l => {
    const t = leafletText(l.key, lang, saved[savedKey(l.key, lang)] || null)
    return t ? { key: l.key, emoji: l.emoji, title: t.title, edited: t.edited, message: leafletMessage(t, c, lang) } : null
  }).filter(Boolean)
  return NextResponse.json({
    lang, langs: LEAFLET_LANGS.map(l => ({ code: l.code, label: l.label, native: l.native })),
    clinic: c, sheets,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
