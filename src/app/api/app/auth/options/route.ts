// GET /api/app/auth/options  (React Native app, Dec 2026)
// Which sign-in ways are switched on, so the app never opens on a tab that
// can't work (mobile-number codes stay off until NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED).
import { NextResponse } from 'next/server'
import { whatsappLoginEnabled } from '@/lib/whatsappLogin'

export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ mobile: whatsappLoginEnabled(), email: true }, { headers: { 'Cache-Control': 'no-store' } })
}
