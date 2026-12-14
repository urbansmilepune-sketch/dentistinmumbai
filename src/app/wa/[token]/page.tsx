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
  title: { absolute: 'Finish your case | Dentist In India' },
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
  // ?to=jobs / ?to=my-jobs (&chat=<job id>): job alerts and new applicants (4 Dec 2026).
  const jobs = sp.to === 'jobs' || sp.to === 'my-jobs'
  // ?to=communities: the weekly community nudge (6 Dec 2026).
  const communities = sp.to === 'communities'
  const myJobs = sp.to === 'my-jobs'
  const chat = typeof sp.chat === 'string' && /^[0-9a-f-]{36}$/i.test(sp.chat) ? sp.chat : ''
  const alerts = sp.to === 'alerts' || week || firstCase || consultants || messages || jobs || communities
  const dest = week ? 'week' : firstCase ? 'first-case' : consultants ? 'consultants' : messages ? 'messages' : communities ? 'communities' : myJobs ? 'my-jobs' : jobs ? 'jobs' : 'alerts'
  const loginDest = consultants ? 'consultants/requests' : messages ? (chat ? `messages/${chat}` : 'messages') : myJobs ? (chat ? `jobs/mine/${chat}` : 'jobs/mine') : dest

  const card: React.CSSProperties = { maxWidth: 440, margin: '48px auto', padding: '28px 24px', background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, textAlign: 'center' }
  const btn: React.CSSProperties = { display: 'block', width: '100%', padding: '14px 18px', borderRadius: 12, border: 0, background: '#1877F2', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', textDecoration: 'none' }

  return (
    <NationalShell badge={communities ? 'Communities' : jobs ? 'Jobs' : messages ? 'Messages' : consultants ? 'Consultants' : week ? 'Your Week' : firstCase ? 'Post a Case' : alerts ? 'Alerts' : 'Post a Case'}>
      <main style={{ padding: '0 16px' }}>
        <div style={card}>
          {name && !failed ? (
            <>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0F1923', marginBottom: 8 }}>{communities ? 'Your Communities' : myJobs ? 'See Your Applicants' : jobs ? 'New Jobs for You' : messages ? 'Read Your Message' : consultants ? 'Your Consultant Requests' : week ? 'Your Week on DentistIn India' : firstCase ? 'Post Your First Case' : alerts ? 'Your DentistIn India Alerts' : 'Your WhatsApp photos are ready'}</h1>
              <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, marginBottom: 20 }}>
                {communities ? `Continue as ${name} to see what's new in your communities.` : myJobs ? `Continue as ${name} to see who applied and reply to them.` : jobs ? `Continue as ${name} to see the new jobs near you and apply.` : messages ? `Continue as ${name} to read the private message from a colleague and reply.` : consultants ? `Continue as ${name} to see the request, X-rays and replies.` : week ? `Continue as ${name} to see who viewed your cases, followed you and replied this week.` : firstCase ? `Continue as ${name}. Add 1 to 4 photos and one line, and we fill in the rest.` : alerts ? `Continue as ${name} to see who followed you, liked your cases and replied.` : `Continue as ${name} to add the case details and patient consent.`}
              </p>
              <form method="post" action="/api/auth/whatsapp-link">
                <input type="hidden" name="token" value={token} />
                {alerts && <input type="hidden" name="to" value={dest} />}
                {(messages || myJobs) && chat && <input type="hidden" name="chat" value={chat} />}
                <button type="submit" style={btn}>{communities ? 'Open My Communities' : myJobs ? 'My Applicants' : jobs ? 'See Jobs' : messages ? 'Read Message' : consultants ? 'My Requests' : week ? 'My Week' : firstCase ? 'Post My First Case' : alerts ? 'My Alerts' : 'Continue to My Case'}</button>
              </form>
            </>
          ) : (
            <>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0F1923', marginBottom: 8 }}>
                {failed ? 'We could not sign you in' : check.ok || (!check.ok && check.reason === 'expired') ? 'This link has expired' : 'This link is not valid'}
              </h1>
              <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, marginBottom: 20 }}>
                {communities ? 'Sign in with the same email you use on your city site to see your communities.' : jobs ? 'Sign in with the same email you use on your city site to see jobs and applicants.' : messages ? 'Sign in with the same email you use on your city site to read your messages.' : consultants ? 'Sign in with the same email you use on your city site to see your consultant requests.' : week ? 'Sign in with the same email you use on your city site to see your week.' : firstCase ? 'Sign in with the same email you use on your city site to post your first case.' : alerts ? 'Sign in with the same email you use on your city site to see your alerts.' : 'Your photos are still saved. Sign in with the same email you use on your city site and they will be waiting for you.'}
              </p>
              <Link href={alerts ? `/for-dentists/login?next=/${loginDest}` : '/for-dentists/login?next=/cases/new'} style={btn}>{communities ? 'Sign In and Open Communities' : jobs ? 'Sign In and See Jobs' : messages ? 'Sign In and Read Messages' : consultants ? 'Sign In and See My Requests' : week ? 'Sign In and See My Week' : firstCase ? 'Sign In and Post My Case' : alerts ? 'Sign In and See My Alerts' : 'Sign In and Finish My Case'}</Link>
            </>
          )}
        </div>
      </main>
    </NationalShell>
  )
}
