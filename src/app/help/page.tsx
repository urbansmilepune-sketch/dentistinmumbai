import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import { HelpComposer, OfferHelp } from '@/components/national/love/HelpForms'
import { ActionButton, btn } from '@/components/national/love/LoveButtons'
import { getViewerDentist, isNationalRequest, cityNameOf, ui } from '@/lib/national'
import { loadHelp, type HelpPerson } from '@/lib/help'
import { alertWhen } from '@/components/national/AlertLine'

// dentistinindia.in/help (6 Dec 2026, features dentists will love):
// Help in a crisis. See src/lib/help.ts.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Help a Colleague | DentistIn India' }, robots: { index: false, follow: false } }

function digits(p: string): string {
  const d = p.replace(/\D/g, '')
  return d.length === 10 ? `91${d}` : d
}

function Contact({ p }: { p: HelpPerson }) {
  if (!p.phone) return <span style={{ fontSize: 13, color: '#64748B' }}>No phone number on their profile. Send them a message from their profile.</span>
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <a href={`tel:+${digits(p.phone)}`} style={btn}>📞 Call</a>
      <a href={`https://wa.me/${digits(p.phone)}`} target="_blank" rel="noopener noreferrer" style={{ ...btn, color: '#166534', border: '1px solid #86EFAC' }}>WhatsApp</a>
    </div>
  )
}

function neededLabel(d: string | null): string | null {
  if (!d) return null
  return 'Needed by ' + new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

const pill: React.CSSProperties = { fontSize: 12, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: '#FEF2F2', color: '#991B1B' }
const bodyText: React.CSSProperties = { margin: 0, fontSize: 15, color: '#0F1923', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }

export default async function HelpPage() {
  if (!(await isNationalRequest())) redirect('/api/auth/india-handoff?next=home')
  const viewer = await getViewerDentist()
  if (!viewer) redirect('/for-dentists/login?next=%2Fhelp')
  if (!viewer.is_active) notFound()
  const { requests, enabled } = await loadHelp({ id: viewer.id, city: viewer.city ?? null })
  const city = cityNameOf(viewer.city) || ''
  const mine = requests.filter(r => r.mine)
  const others = requests.filter(r => !r.mine)

  return (
    <NationalShell>
      <main style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ ...ui.h1, fontSize: 24, margin: 0 }}>Help a Colleague</h1>
          <p style={{ ...ui.sub, fontSize: 14 }}>Compressor broke? Unwell tomorrow with patients booked? Ask dentists in your city to lend equipment or cover a day. Requests close by themselves after 14 days.</p>
        </div>
        {!enabled ? (
          <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>Help requests open in a few days. Please check back soon.</div>
        ) : (
          <>
            {city ? (
              <section style={ui.card}><HelpComposer city={city} /></section>
            ) : (
              <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>Add your city to your profile to ask or help colleagues nearby.</div>
            )}

            {mine.length > 0 && <h2 style={{ ...ui.h2, margin: '6px 0 0', fontSize: 17 }}>Your Requests</h2>}
            {mine.map(r => (
              <article key={r.id} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={pill}>{r.kindLabel}</span>
                  <span style={{ fontSize: 12.5, color: '#64748B' }}>{alertWhen(r.createdAt)}{r.neededBy ? ` · ${neededLabel(r.neededBy)}` : ''}</span>
                  {r.status !== 'open' && <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>{r.status === 'resolved' ? '✓ Solved' : 'Closed'}</span>}
                </div>
                <p style={bodyText}>{r.body}</p>
                {r.offerList.length === 0 && r.status === 'open' && <span style={{ fontSize: 13.5, color: '#64748B' }}>No offers yet. Colleagues in {r.place} can see this now.</span>}
                {r.offerList.map(o => (
                  <div key={o.id} style={{ background: o.status === 'accepted' ? '#F0FDF4' : '#F8FAFC', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <Avatar name={o.by.name} photo={o.by.photo} size={34} />
                      <Link href={`/professional/${o.by.slug}`} style={{ fontWeight: 700, fontSize: 14, color: '#0F1923', textDecoration: 'none' }}>{o.by.name}</Link>
                      {o.status === 'accepted' && <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: '#166534' }}>✓ Accepted</span>}
                    </div>
                    {o.note && <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.5, overflowWrap: 'anywhere' }}>{o.note}</p>}
                    {o.status === 'accepted'
                      ? <Contact p={o.by} />
                      : r.status === 'open' && <div><ActionButton url="/api/help/accept" body={{ offerId: o.id }} label="Accept and Share Numbers" kind="primary" /></div>}
                  </div>
                ))}
                {r.status === 'open' && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <ActionButton url="/api/help/close" body={{ requestId: r.id, resolved: true }} label="Mark Solved" />
                    <ActionButton url="/api/help/close" body={{ requestId: r.id, resolved: false }} label="Close Request" confirmText="Close without help?" />
                  </div>
                )}
              </article>
            ))}

            <h2 style={{ ...ui.h2, margin: '6px 0 0', fontSize: 17 }}>{city ? `Colleagues in ${city} Who Need Help` : 'Colleagues Who Need Help'}</h2>
            {others.length === 0 && <div style={{ ...ui.card, fontSize: 14, color: '#475569' }}>Nobody nearby needs help right now. When someone does, it shows here and on your home page.</div>}
            {others.map(r => (
              <article key={r.id} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10, opacity: r.status === 'open' ? 1 : 0.7 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <Avatar name={r.requester.name} photo={r.requester.photo} size={38} />
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/professional/${r.requester.slug}`} style={{ fontWeight: 700, fontSize: 14.5, color: '#0F1923', textDecoration: 'none' }}>{r.requester.name}</Link>
                    <div style={{ fontSize: 12.5, color: '#64748B' }}>{[r.area, r.place].filter(Boolean).join(', ')} · {alertWhen(r.createdAt)}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={pill}>{r.kindLabel}</span>
                  {r.neededBy && <span style={{ fontSize: 12.5, fontWeight: 700, color: '#B45309' }}>{neededLabel(r.neededBy)}</span>}
                  {r.offers > 0 && <span style={{ fontSize: 12.5, color: '#64748B' }}>{r.offers} offer{r.offers === 1 ? '' : 's'} so far</span>}
                </div>
                <p style={bodyText}>{r.body}</p>
                {r.myOffer?.status === 'accepted' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 13.5, color: '#166534', fontWeight: 700 }}>✓ {r.requester.name} accepted your offer. Get in touch:</span>
                    <Contact p={r.requester} />
                  </div>
                ) : r.status !== 'open' ? (
                  <span style={{ fontSize: 13.5, color: '#166534', fontWeight: 700 }}>{r.status === 'resolved' ? '✓ Sorted. Thank you, colleagues.' : 'Closed.'}</span>
                ) : r.myOffer ? (
                  <span style={{ fontSize: 13.5, color: '#1D4ED8', fontWeight: 700 }}>✓ Offer sent. You&apos;ll get an alert if they accept.</span>
                ) : (
                  <div style={{ width: '100%' }}><OfferHelp requestId={r.id} /></div>
                )}
              </article>
            ))}
          </>
        )}
      </main>
    </NationalShell>
  )
}
