import type { Metadata } from 'next'
import Link from 'next/link'
import NationalShell from '@/components/national/NationalShell'
import { adminDb } from '@/lib/national'
import { checkWaLoginToken } from '@/lib/waLoginLink'
import { drName } from '@/lib/dentistName'

// Landing page for the link in our WhatsApp "photos saved" reply. One tap
// signs the dentist in on dentistinindia.in and opens /cases/new. The tap is
// a POST so WhatsApp's link-preview robot (which only GETs) can't sign in.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Finish your case | Dentist In India',
  robots: { index: false, follow: false },
}

export default async function WaCaseLinkPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>
}) {
  const { token } = await params
  const sp = await searchParams
  const check = checkWaLoginToken(token)
  let name: string | null = null
  if (check.ok) {
    const { data } = await adminDb().from('dentists').select('name, email, is_active').eq('id', check.dentistId).maybeSingle()
    if (data?.email && data.is_active !== false) name = drName((data as any).name)
  }
  const failed = sp.error === '1'
  // ?to=alerts: the link in the WhatsApp activity summary (27 Nov 2026).
  // ?to=week: the link in the Monday "Your week" recap.
  // ?to=first-case: the first-case nudge after claiming a profile.
  // ?to=consultants: visiting-consultant requests and updates (1 Dec 2026).
  const week = sp.to === 'week'
  const firstCase = sp.to === 'first-case'
  const consultants = sp.to === 'consultants'
  // ?to=messages (&chat=<id>): private messages from another dentist (3 Dec 2026).
  const messages = sp.to === 'messages'
  const chat = typeof sp.chat === 'string' && /^[0-9a-f-]{36}$/i.test(sp.chat) ? sp.chat : ''
  const alerts = sp.to === 'alerts' || week || firstCase || consultants || messages
  const dest = week ? 'week' : firstCase ? 'first-case' : consultants ? 'consultants' : messages ? 'messages' : 'alerts'
  const loginDest = consultants ? 'consultants/requests' : messages ? (chat ? `messages/${chat}` : 'messages') : dest

  const card: React.CSSProperties = { maxWidth: 440, margin: '48px auto', padding: '28px 24px', background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, textAlign: 'center' }
  const btn: React.CSSProperties = { display: 'block', width: '100%', padding: '14px 18px', borderRadius: 12, border: 0, background: '#0F766E', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', textDecoration: 'none' }

  return (
    <NationalShell badge={messages ? 'Messages' : consultants ? 'Consultants' : week ? 'Your week' : firstCase ? 'Post a Case' : alerts ? 'Alerts' : 'Post a Case'}>
      <main style={{ padding: '0 16px' }}>
        <div style={card}>
          {name && !failed ? (
            <>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0F1923', marginBottom: 8 }}>{messages ? 'Read your message' : consultants ? 'See your consultant requests' : week ? 'See your week on DentistIn India' : firstCase ? 'Post your first case' : alerts ? 'See your DentistIn India alerts' : 'Your WhatsApp photos are ready'}</h1>
              <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, marginBottom: 20 }}>
                {messages ? `Continue as ${name} to read the private message from a colleague and reply.` : consultants ? `Continue as ${name} to see the request, X-rays and replies.` : week ? `Continue as ${name} to see who viewed your cases, followed you and replied this week.` : firstCase ? `Continue as ${name}. Add 1 to 4 photos and one line, and we fill in the rest.` : alerts ? `Continue as ${name} to see who followed you, liked your cases and replied.` : `Continue as ${name} to add the case details and patient consent.`}
              </p>
              <form method="post" action="/api/auth/whatsapp-link">
                <input type="hidden" name="token" value={token} />
                {alerts && <input type="hidden" name="to" value={dest} />}
                {messages && chat && <input type="hidden" name="chat" value={chat} />}
                <button type="submit" style={btn}>{messages ? 'Read message' : consultants ? 'See my requests' : week ? 'See my week' : firstCase ? 'Post my first case' : alerts ? 'See my alerts' : 'Continue to my case'}</button>
              </form>
            </>
          ) : (
            <>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0F1923', marginBottom: 8 }}>
                {failed ? 'We could not sign you in' : check.ok || (!check.ok && check.reason === 'expired') ? 'This link has expired' : 'This link is not valid'}
              </h1>
              <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, marginBottom: 20 }}>
                {messages ? 'Sign in with the same email you use on your city site to read your messages.' : consultants ? 'Sign in with the same email you use on your city site to see your consultant requests.' : week ? 'Sign in with the same email you use on your city site to see your week.' : firstCase ? 'Sign in with the same email you use on your city site to post your first case.' : alerts ? 'Sign in with the same email you use on your city site to see your alerts.' : 'Your photos are still saved. Sign in with the same email you use on your city site and they will be waiting for you.'}
              </p>
              <Link href={alerts ? `/for-dentists/login?next=/${loginDest}` : '/for-dentists/login?next=/cases/new'} style={btn}>{messages ? 'Sign in and read messages' : consultants ? 'Sign in and see my requests' : week ? 'Sign in and see my week' : firstCase ? 'Sign in and post my case' : alerts ? 'Sign in and see my alerts' : 'Sign in and finish my case'}</Link>
            </>
          )}
        </div>
      </main>
    </NationalShell>
  )
}
