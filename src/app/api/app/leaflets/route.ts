// GET /api/app/leaflets?lang=en  (React Native app, 7 Dec 2026): Patient
// Leaflets, as on Dashboard > Patient Leaflets: every aftercare sheet in the
// chosen language with the clinic's own edits, as WhatsApp-ready text plus
// the parts the app needs to draw the branded JPG / PDF (via /app-sheet).
// Owner and clinic team members (same as the website's getClinicOwner).
import { NextRequest, NextResponse } from 'next/server'
import { appMember, serviceDb } from '@/lib/appApi'
import { LEAFLETS, LEAFLET_LANGS, contactLabel, isLeafletLang, leafletMessage, leafletText, savedKey, type LeafletLangCode } from '@/lib/leaflets'
import { loadLeafletClinic, loadSavedLeaflets, logoDataUri } from '@/lib/leafletsServer'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const member = await appMember(request, db)
  if (!member) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const raw = request.nextUrl.searchParams.get('lang') || 'en'
  const lang: LeafletLangCode = isLeafletLang(raw) ? raw : 'en'
  const [clinic, { saved }] = await Promise.all([loadLeafletClinic(member.id, db), loadSavedLeaflets(member.id, db)])
  const c = { name: clinic?.name || 'Your Clinic', phone: clinic?.phone ?? null }
  const label = contactLabel(lang)
  const sheets = LEAFLETS.map(l => {
    const t = leafletText(l.key, lang, saved[savedKey(l.key, lang)] || null)
    return t ? {
      key: l.key, emoji: l.emoji, title: t.title, edited: t.edited, message: leafletMessage(t, c, lang),
      content: { title: t.title, intro: t.intro, points: t.points, callout: t.call, contactLabel: label },
    } : null
  }).filter(Boolean)
  const info = LEAFLET_LANGS.find(l => l.code === lang)!
  return NextResponse.json({
    lang, script: info.script, langs: LEAFLET_LANGS.map(l => ({ code: l.code, label: l.label, native: l.native })),
    clinic: c,
    brand: {
      name: c.name, doctor: clinic?.doctor ?? null, phone: c.phone, address: clinic?.address ?? null,
      logo: await logoDataUri(clinic?.logo ?? null),
    },
    sheets,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
