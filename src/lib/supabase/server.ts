import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'

// The DentistIn phone app (native-app/, Dec 2026) signs in with a session
// token instead of a cookie. It sends `X-DentistIn-App: native` plus
// `Authorization: Bearer <access token>`. Only when BOTH are present do we
// use that token, so cron routes (which send `Bearer CRON_SECRET`) and the
// website (cookies) behave exactly as before.
async function appBearer(): Promise<string | null> {
  try {
    const h = await headers()
    if (h.get('x-dentistin-app') !== 'native') return null
    const m = /^Bearer\s+(.+)$/i.exec(h.get('authorization') || '')
    return m ? m[1].trim() : null
  } catch {
    return null
  }
}

export async function createClient() {
  const cookieStore = await cookies()
  const bearer = await appBearer()
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return bearer ? [] : cookieStore.getAll() },
        setAll(cookiesToSet) {
          if (bearer) return
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options))
          } catch {}
        },
      },
      ...(bearer ? { global: { headers: { Authorization: `Bearer ${bearer}` } } } : {}),
    }
  )
  if (bearer) {
    // Database calls already carry the app's token (header above), so RLS
    // sees the dentist. getUser() has no cookie session, so check the token.
    const getUser = client.auth.getUser.bind(client.auth)
    client.auth.getUser = ((jwt?: string) => getUser(jwt ?? bearer)) as typeof client.auth.getUser
  }
  return client
}
