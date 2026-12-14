import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import NationalShell from '@/components/national/NationalShell'
import Avatar from '@/components/national/home/Avatar'
import YearShareButton from '@/components/national/YearShareButton'
import { adminDb, getViewerDentist, isNationalRequest, ui } from '@/lib/national'
import { NATIONAL_ORIGIN } from '@/config/cities'
import { drName } from '@/lib/dentistName'
import { readPrivacy, shownPhoto } from '@/lib/networkPrivacy'
import { loadYearReview, parseYear, reviewYear, yearStats } from '@/lib/yearReview'

// Year in Review (6 Dec 2026, features dentists will love). The owner sees
// their year with a Share button; anyone opening a shared link sees the same
// numbers (unless What Others See > Follower Counts is off) and a way to join.
export const dynamic = 'force-dynamic'

async function loadDentist(slug: string) {
  const { data } = await adminDb().from('dentists').select('*').eq('slug', slug).order('created_at', { ascending: true }).limit(1)
  const d = data?.[0]
  return d && d.is_active !== false ? d : null
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ y?: string }> }): Promise<Metadata> {
  const { slug } = await params
  const year = parseYear((await searchParams).y)
  const d = await loadDentist(slug)
  if (!d) return { title: { absolute: 'Year in Review | DentistIn India' }, robots: { index: false, follow: false } }
  const title = `${drName(d.name)}'s ${year} on DentistIn India`
  const img = `${NATIONAL_ORIGIN}/api/og/year/${d.slug}?y=${year}`
  return {
    title: { absolute: title },
    description: 'Cases shared, colleagues helped and lessons learnt with dentists across India.',
    robots: { index: false, follow: true },
    openGraph: { title, type: 'website', siteName: 'DentistIn India', url: `${NATIONAL_ORIGIN}/year/${d.slug}?y=${year}`, images: [{ url: img, width: 1200, height: 630, type: 'image/png', alt: title }] },
    twitter: { card: 'summary_large_image', title, images: [img] },
  }
}

export default async function YearPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ y?: string }> }) {
  const { slug } = await params
  const year = parseYear((await searchParams).y)
  if (!(await isNationalRequest())) redirect(`${NATIONAL_ORIGIN}/year/${encodeURIComponent(slug)}?y=${year}`)
  const d = await loadDentist(slug)
  if (!d) notFound()
  const viewer = await getViewerDentist()
  const isOwner = !!viewer && viewer.id === d.id
  const review = await loadYearReview(d, year)
  const showNumbers = isOwner || readPrivacy(d.network_privacy).counts
  const stats = showNumbers ? yearStats(review) : []
  const name = drName(d.name)
  const thisYear = reviewYear().year
  const shareLine = stats.slice(0, 2).map(s => `${s.n} ${s.label}`).join(', ')

  const big: React.CSSProperties = { fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 34, color: '#fff', lineHeight: 1 }
  return (
    <NationalShell>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section style={{ background: 'linear-gradient(160deg, #0F1923 0%, #1E293B 100%)', borderRadius: 18, padding: '24px 20px', color: '#fff', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 800, fontSize: 15 }}>DentistIn <span style={{ color: '#93C5FD' }}>India</span></span>
            <span style={{ fontSize: 12.5, fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: '#FEF3C7', color: '#78350F' }}>{isOwner ? `My ${year}` : `${year} in Review`}</span>
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <span style={{ borderRadius: '50%', boxShadow: '0 0 0 3px #FCD34D', display: 'inline-flex' }}><Avatar name={name} photo={shownPhoto(d)} size={64} /></span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: '#FCD34D' }}>{review.firstYear ? 'First Year on DentistIn' : `${year} on DentistIn`}</div>
              <h1 style={{ margin: '2px 0 0', fontFamily: 'var(--font-heading)', fontSize: 24, lineHeight: 1.15 }}>{name}</h1>
            </div>
          </div>
          {stats.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {stats.map(s => (
                <div key={s.label} style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: '14px 14px 12px' }}>
                  <div style={big}>{s.n}</div>
                  <div style={{ fontSize: 13, color: '#CBD5E1', marginTop: 4 }}>{s.label}</div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 15, color: '#CBD5E1', lineHeight: 1.6 }}>
              {isOwner
                ? `Your ${year} story starts with one case. Share a case or answer a colleague, and this page fills up.`
                : `Learning and sharing with dentists across India.`}
            </p>
          )}
          {review.busiestMonth && <div style={{ fontSize: 13.5, color: '#CBD5E1' }}>Busiest month: <b style={{ color: '#fff' }}>{review.busiestMonth}</b></div>}
        </section>

        {review.topCase && showNumbers && (
          <Link href={review.topCase.href} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 4, textDecoration: 'none', color: '#0F1923' }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', color: '#B45309' }}>{isOwner ? 'Your Top Case' : 'Top Case'}{review.topCase.specialtyLabel ? ` · ${review.topCase.specialtyLabel}` : ''}</span>
            <span style={{ fontSize: 16, fontWeight: 800 }}>{review.topCase.title}</span>
            <span style={{ fontSize: 13, color: '#64748B' }}>
              {[review.topCase.views ? `${review.topCase.views} views` : '', review.topCase.likes ? `${review.topCase.likes} likes` : '', review.topCase.replies ? `${review.topCase.replies} replies` : ''].filter(Boolean).join(' · ') || 'Shared with dentists across India'}
            </span>
          </Link>
        )}

        {isOwner ? (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ fontWeight: 800, fontSize: 16 }}>Share Your Year</div>
            <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.55 }}>
              Post it on WhatsApp, Instagram or LinkedIn. Colleagues who open it can join DentistIn and follow you.
            </p>
            <YearShareButton slug={d.slug} year={year} dentistId={d.id} line={shareLine} />
            {!readPrivacy(d.network_privacy).counts ? (
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Your counts are hidden in What Others See, so people you share with see the card without numbers.</p>
            ) : null}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {year !== thisYear - 1 && thisYear - 1 >= 2025 && <Link href={`/year/${d.slug}?y=${thisYear - 1}`} style={{ fontSize: 13, color: '#1D4ED8', fontWeight: 700, textDecoration: 'none' }}>{thisYear - 1}</Link>}
              {year !== thisYear && <Link href={`/year/${d.slug}?y=${thisYear}`} style={{ fontSize: 13, color: '#1D4ED8', fontWeight: 700, textDecoration: 'none' }}>{thisYear} So Far</Link>}
            </div>
          </section>
        ) : viewer ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href={`/professional/${d.slug}`} style={ui.btn}>{name}&apos;s Profile</Link>
            <Link href="/year" style={ui.btnGhost}>See My Year</Link>
          </div>
        ) : (
          <section style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ fontWeight: 800, fontSize: 16 }}>Are You a Dentist?</div>
            <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.55 }}>Share cases, ask colleagues and get your own Year in Review. Free for dentists.</p>
            <Link href={d.invite_code ? `/invite/${d.invite_code}` : '/join'} style={ui.btn}>Join DentistIn</Link>
          </section>
        )}
      </main>
    </NationalShell>
  )
}
