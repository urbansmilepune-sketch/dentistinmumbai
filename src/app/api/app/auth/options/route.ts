// GET /api/app/auth/options  (React Native app, Dec 2026)
// Which sign-in ways are switched on, so the app never opens on a tab that
// can't work (mobile-number codes stay off until NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED).
// Also the city list for the app's sign-up screen (3 Dec 2026), so a new
// city site shows up in the app without a new build. A town not on the list
// is sent as city "other" with the town, and lands on dentistin.in.
import { NextResponse } from 'next/server'
import { CITY_CONFIGS } from '@/config/cities'
import { whatsappLoginEnabled } from '@/lib/whatsappLogin'

export const dynamic = 'force-dynamic'

export function GET() {
  const cities = Object.values(CITY_CONFIGS)
    .filter(c => !c.catchAll)
    .map(c => ({ slug: c.citySlug, name: c.cityName, state: c.state }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return NextResponse.json({ mobile: whatsappLoginEnabled(), email: true, cities }, { headers: { 'Cache-Control': 'no-store' } })
}
