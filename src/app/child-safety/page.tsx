import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { getCityBySlug, cityBrandName, cityBrandTld, cityOrigin } from '@/config/cities'
import { COMPANY, COMPANY_ADDRESS_ONE_LINE, legalSite } from '@/config/company'

// Child Safety Standards. Public page linked from the Google Play child
// safety declaration ("Safety standards URL"), so it must stay reachable
// without sign-in on dentistinindia.in. Same layout as /privacy and /terms.

const CHILD_SAFETY_EMAIL = 'app@dentistinindia.in'

async function resolveSite() {
  const h = await headers()
  const city = getCityBySlug(h.get('x-city-slug'))
  return legalSite(city, h.get('x-is-national') === '1', { name: cityBrandName(city), tld: cityBrandTld(city), origin: cityOrigin(city) })
}

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const site = await resolveSite()
  return {
    // Domain suffix comes from the root layout's title template.
    title: 'Child Safety Standards',
    description: `Child Safety Standards for DentistIn — our zero-tolerance policy on child sexual abuse and exploitation, and how to report a concern.`,
    alternates: { canonical: `${site.origin}/child-safety` },
  }
}

type Section = { title: string; paragraphs: string[]; list?: string[] }

const SECTIONS: Section[] = [
  {
    title: '1. Who DentistIn Is For',
    paragraphs: [
      'DentistIn is a professional network and practice tool for registered dentists and dental students. Dentists use it to share clinical cases, ask colleagues for opinions, message each other and run their clinic. It is not a social app for the general public, and it is not designed for children.',
    ],
  },
  {
    title: '2. Zero Tolerance for Child Sexual Abuse and Exploitation',
    paragraphs: [
      'We do not allow child sexual abuse material (CSAM) or any content that sexualises, exploits or endangers children. This applies everywhere on DentistIn: cases, photos, replies, profiles and private messages.',
      'Any account found sharing, requesting or linking to such content is removed from DentistIn.',
    ],
  },
  {
    title: '3. Photos of Child Patients',
    paragraphs: [
      'Dentists sometimes share clinical cases of child patients for professional discussion. These cases must show only what is clinically needed and must not show anything that identifies the child, such as their face, name or phone number. Our team hides cases that break this rule or sends them back to the dentist to fix.',
    ],
  },
  {
    title: '4. How to Report a Concern',
    paragraphs: ['Anyone can report content or a user to us:'],
    list: [
      'In the DentistIn app, on a case: tap the ⋮ button at the top of the case and choose Report or Block.',
      'In the DentistIn app, on a reply: tap the ⋯ button next to the reply and choose Report or Block.',
      'In the DentistIn app, in a private chat: tap the ⋮ button (Chat Options) at the top of the chat and choose to report the chat or block the person.',
      'On the website: use the ⋯ (More Options) menu on a case or reply to report it or block its author.',
      `By email, at any time, including if you do not have an account: ${CHILD_SAFETY_EMAIL}.`,
    ],
  },
  {
    title: '5. Blocking and Deleting Your Account',
    paragraphs: [
      'When you block someone, they can no longer message you or reply to your cases, and you no longer see their cases or replies. You can see and undo your blocks in the app under Me › What Others See.',
      'You can delete your account at any time in the app under Me › Delete My Account, or on the website at /delete-account.',
    ],
  },
  {
    title: '6. What Happens After a Report',
    paragraphs: [
      'Every report is reviewed by our team. Where content breaks these standards, we remove it and suspend or remove the account responsible.',
      'Concerns involving child sexual abuse material are reported to the relevant authorities, as required by law. We cooperate with law enforcement in any investigation.',
    ],
  },
  {
    title: '7. Contact for Child Safety Concerns',
    paragraphs: [
      `To raise a child safety concern, or to ask about these standards, email ${CHILD_SAFETY_EMAIL}. If a child is in immediate danger, please contact your local police first.`,
    ],
  },
]

export default async function ChildSafetyPage() {
  const site = await resolveSite()

  return (
    <>
      <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
        <nav className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 68 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, background: 'var(--blue)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontFamily: 'var(--font-heading)', fontSize: 18 }}>D</div>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17 }}>{site.brandName}<span style={{ color: 'var(--blue)' }}>{site.brandTld}</span></span>
          </Link>
        </nav>
      </header>

      <main style={{ background: 'var(--bg)', minHeight: '100vh', padding: '48px 16px' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <div style={{ marginBottom: 32 }}>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', marginBottom: 8 }}>Child Safety Standards</h1>
            <p style={{ color: 'var(--muted)', fontSize: 14 }}>Last updated: December 2026</p>
          </div>

          <div className="cs-card" style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 16 }}>
            {SECTIONS.map(section => (
              <section key={section.title} style={{ marginBottom: 28 }}>
                <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 18, marginBottom: 10 }}>{section.title}</h2>
                {section.paragraphs.map((p, i) => (
                  <p key={i} style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 10 }}>{p}</p>
                ))}
                {section.list && (
                  <ul style={{ paddingLeft: 20, margin: 0 }}>
                    {section.list.map((item, i) => (
                      <li key={i} style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 6 }}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
            <div style={{ marginTop: 8, paddingTop: 20, borderTop: '1px solid var(--border)', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
              <strong>{COMPANY.legalName}</strong><br />
              {COMPANY_ADDRESS_ONE_LINE}<br />
              Child safety: <a href={`mailto:${CHILD_SAFETY_EMAIL}`} style={{ color: 'var(--blue)' }}>{CHILD_SAFETY_EMAIL}</a>
            </div>
          </div>
        </div>
      </main>

      <footer style={{ background: '#0A1628', padding: '32px 20px', color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24, marginBottom: 8, flexWrap: 'wrap' }}>
          <Link href="/privacy" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Privacy Policy</Link>
          <Link href="/terms" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Terms of Use</Link>
          <Link href="/contact" style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Contact</Link>
        </div>
        <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} DentistIn. All rights reserved.</p>
      </footer>

      <style>{`
        .cs-card { padding: 24px 20px; }
        @media (min-width: 640px) { .cs-card { padding: 48px; } }
      `}</style>
    </>
  )
}
