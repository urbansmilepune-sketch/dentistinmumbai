// GET /api/consultant-enquiry/<slug> (9 Dec 2026): the "Send Enquiry" button
// on a No Clinic Yet dentist's city-site page. Opens a WhatsApp chat with the
// dentist with a ready message, so their number is never printed on the page.
// Logs a whatsapp_click like the clinic pages do.
import { NextResponse, type NextRequest } from 'next/server'
import { adminDb } from '@/lib/national'
import { whatsappLink } from '@/lib/phone'
import { consultantCitySlug } from '@/lib/consultant'
import { getCityBySlug, cityOrigin } from '@/config/cities'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const db = adminDb()
  const { data: d } = await db.from('dentists')
    .select('id, name, slug, whatsapp, phone, account_type, is_active, student_place')
    .eq('slug', slug).eq('is_active', true).maybeSingle()
  const cSlug = d && d.account_type === 'no_clinic' ? consultantCitySlug(d.student_place) : null
  if (!d || !cSlug) return NextResponse.redirect(new URL('/dentists', request.url), 302)

  const city = getCityBySlug(cSlug)
  const name = String(d.name || '').replace(/^\s*dr\b\.?\s*/i, '').trim()
  const text = `Hi Dr. ${name}, I found you on ${city.domain}. I'd like to ask where and when you see patients.`
  const wa = whatsappLink(d.whatsapp || d.phone, text)
  if (!wa) return NextResponse.redirect(`${cityOrigin(city)}/dentist/${d.slug}`, 302)

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || null
  try {
    await db.from('analytics_events').insert({ dentist_id: d.id, event_type: 'whatsapp_click', ip, created_at: new Date().toISOString() })
    await db.rpc('increment_counter', { dentist_id: d.id, field_name: 'whatsapp_clicks' })
  } catch (err) {
    console.warn('[consultant-enquiry] track failed', err)
  }
  const res = NextResponse.redirect(wa, 302)
  res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return res
}
