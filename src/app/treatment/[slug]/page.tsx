import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getCityBySlug, cityOrigin } from '@/config/cities'
import { getAreaTreatmentCompleteCounts } from '@/lib/cache/public-pages'
import SiteHeader from '@/components/SiteHeader'
import AreaFAQAccordion from '@/app/area/[slug]/AreaFAQAccordion'
import DentistResultCard, { type ResultDentist } from '@/components/DentistResultCard'
import { NAVY } from '@/app/dentist/[slug]/profileTheme'
import {
  TREATMENT_GUIDES, believableFees, feeStats, fairOrder, inr, todayIST,
  type Faq,
} from '@/lib/treatmentGuides'
import { applyPatientVisibility } from '@/lib/patientVisibility'

// City-wide treatment page (/treatment/[slug]) on every city site. Root canal
// and dental implants have bespoke pages; every other treatment renders here
// in the same answer-first format (approved braces mockup, Ashish, 14 Dec
// 2026): a price answer on the first screen, cost by type, the fees this
// city's dentists publish, a short fair-ordered dentist list, then FAQ.
//
// Neutral by design: no dentist or team member is shown as author, reviewer or
// featured above others (Ashish, 6 Nov + 14 Dec 2026).
//
// headers() forces dynamic rendering.
export const dynamic = 'force-dynamic'

const BLUE = '#1877F2'
const ORANGE = '#EF8232'
const INK = '#0F172A'
const CARDS = 6

interface Props {
  params: Promise<{ slug: string }>
}

type Row = Omit<ResultDentist, 'dentist_treatments'> & {
  areas: { id?: number; name: string; slug: string } | null
  dentist_treatments?: { fee_from: number | null; fee_to: number | null }[]
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const supabase = await createClient()
  const h = await headers()
  const city = getCityBySlug(h.get('x-city-slug'))
  const C = city.cityName
  const { data: treatment } = await supabase.from('treatments').select('id, name').eq('slug', slug).single()
  if (!treatment) return {}
  const g = TREATMENT_GUIDES[slug]
  const canonical = `${cityOrigin(city)}/treatment/${slug}`
  if (g) {
    const a = g.answer(C)
    return {
      title: { absolute: `${g.costTitle} in ${C}: ${g.titleRange} (2026)` },
      description: `${a.bold}${a.rest} Compare fees published by ${C} dentists and book free.`,
      alternates: { canonical },
    }
  }
  return {
    title: { absolute: `${treatment.name} in ${C}: Dentists & Fees` },
    description: `Compare dentists offering ${treatment.name} in ${C}. Check fees, registration details, clinic timings, and book free.`,
    alternates: { canonical },
  }
}

export default async function TreatmentPage({ params }: Props) {
  const { slug } = await params
  const supabase = await createClient()
  const h = await headers()
  const city = getCityBySlug(h.get('x-city-slug'))
  const C = city.cityName
  const origin = cityOrigin(city)

  const { data: treatment } = await supabase.from('treatments').select('id, name, slug').eq('slug', slug).single()
  if (!treatment) notFound()
  const g = TREATMENT_GUIDES[slug] ?? null
  const floor = g?.floor ?? 1

  // Every active dentist in this city offering the treatment, with this
  // treatment's fee embedded. Used for the fee table AND the card list, so the
  // card order can be fair across all of them (not the top of rank_score).
  const [{ data: rowsRaw }, atCounts, { data: allTreatments }] = await Promise.all([
    supabase
      .from('dentists')
      .select(`
        id, slug, name, clinic_name, qualifications, experience_years,
        gender, consultation_fee, emi_available, is_verified, verified_at, tier,
        profile_photo, working_hours, avg_rating, review_count, hidden_fields,
        areas(id, name, slug),
        dentist_treatments!inner(fee_from, fee_to, treatment_id)
      `)
      .eq('is_active', true)
      .eq('city', city.citySlug)
      .eq('dentist_treatments.treatment_id', treatment.id)
      .limit(1000),
    getAreaTreatmentCompleteCounts(city.citySlug),
    supabase.from('treatments').select('name, slug').order('sort_order'),
  ])
  // What patients see (18 Dec 2026): hidden prices drop out of the stats too.
  const rows = (rowsRaw || []).map(d => applyPatientVisibility(d)) as unknown as Row[]
  const total = rows.length

  const list = rows.map(r => {
    const f = r.dentist_treatments?.[0]?.fee_from
    const t = r.dentist_treatments?.[0]?.fee_to
    const ok = typeof f === 'number' && f >= floor
    return {
      ...r,
      dentist_treatments: undefined,
      _feeFrom: ok ? (f as number) : null,
      _feeTo: ok && typeof t === 'number' && t > (f as number) ? t : null,
    }
  })

  const { kept, dropped } = believableFees(rows.map(r => r.dentist_treatments?.[0]?.fee_from), floor)
  const stats = feeStats(kept)

  // Published fees grouped by area.
  type Agg = { id?: number; name: string; slug: string; n: number; min: number; max: number }
  const byArea = new Map<string, Agg>()
  for (const d of list) {
    if (d._feeFrom === null || !d.areas?.slug) continue
    const a = byArea.get(d.areas.slug) ?? { id: d.areas.id, name: d.areas.name, slug: d.areas.slug, n: 0, min: Infinity, max: 0 }
    a.n++
    a.min = Math.min(a.min, d._feeFrom)
    a.max = Math.max(a.max, d._feeTo ?? d._feeFrom)
    byArea.set(d.areas.slug, a)
  }
  const feeAreas = [...byArea.values()].sort((x, y) => y.n - x.n || x.min - y.min).slice(0, 10)
  const isLive = (id?: number) => id !== undefined && (atCounts[`${id}:${treatment.id}`] ?? 0) >= 3
  const range = (a: Agg) => (a.max > a.min ? `${inr(a.min)} – ${inr(a.max)}` : `From ${inr(a.min)}`)

  const cards = fairOrder(list).slice(0, CARDS)
  const noteFor = (d: { _feeFrom: number | null }) =>
    d._feeFrom !== null ? `${treatment.name} from ${inr(d._feeFrom)}` : `Offers ${treatment.name}`

  const answer = g?.answer(C)
  const publishedLine = stats
    ? `${stats.n} ${C} dentist${stats.n === 1 ? '' : 's'} on dentistIN publish a ${g?.short ?? treatment.name.toLowerCase()} fee, with a typical starting fee of ${inr(stats.median)}.`
    : ''
  const firstFaq: Faq = {
    q: `How much does ${treatment.name.toLowerCase()} cost in ${C}?`,
    a: answer
      ? `${answer.bold}${answer.rest} ${publishedLine}`.trim()
      : stats
        ? publishedLine
        : `The cost depends on your case and the materials used. Dentists below show a starting fee where they have published one.`,
  }
  const faqs: Faq[] = [firstFaq, ...(g ? g.faqs(C) : [])]
  const others = (allTreatments || []).filter(t => t.slug !== slug)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'MedicalWebPage',
    name: g ? `${g.costTitle} in ${C}` : `${treatment.name} in ${C}`,
    description: answer ? `${answer.bold}${answer.rest}` : `Dentists offering ${treatment.name} in ${C}.`,
    url: `${origin}/treatment/${slug}`,
    medicalAudience: { '@type': 'MedicalAudience', audienceType: 'Patient' },
    about: { '@type': 'MedicalProcedure', name: treatment.name },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: C, item: origin },
        { '@type': 'ListItem', position: 2, name: 'Treatments', item: `${origin}/dentists` },
        { '@type': 'ListItem', position: 3, name: treatment.name, item: `${origin}/treatment/${slug}` },
      ],
    },
  }
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }

  const sec = { background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: '20px 18px', marginBottom: 16 } as const
  const h2 = { fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 21, lineHeight: 1.25, color: INK, margin: '0 0 12px' } as const
  const p = { fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, margin: '0 0 12px' } as const
  const note = { fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, margin: '10px 0 0' } as const
  const th = { textAlign: 'left' as const, padding: '9px 10px', fontSize: 12.5, fontWeight: 700, color: '#475569', background: '#F1F5F9' }
  const td = { padding: '9px 10px', fontSize: 14, color: 'var(--text-secondary)', borderTop: '1px solid var(--border)', verticalAlign: 'top' as const }
  const allLink = `/dentists?treatment=${slug}`

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <SiteHeader city={city} />

      {/* HERO: the answer is on the first screen. */}
      <section style={{ background: INK, padding: '22px 16px 26px' }}>
        <div className="container" style={{ maxWidth: 860 }}>
          <nav aria-label="Breadcrumb" style={{ display: 'flex', gap: 6, fontSize: 13, color: 'rgba(255,255,255,0.65)', marginBottom: 12, flexWrap: 'wrap' }}>
            <Link href="/" style={{ color: 'rgba(255,255,255,0.85)' }}>{C}</Link>
            <span>›</span>
            <Link href="/dentists" style={{ color: 'rgba(255,255,255,0.85)' }}>Treatments</Link>
            <span>›</span>
            <span style={{ color: '#fff', fontWeight: 600 }}>{treatment.name}</span>
          </nav>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.5rem, 4.5vw, 2.2rem)', color: '#fff', margin: '0 0 16px', lineHeight: 1.2 }}>
            {g ? `${g.costTitle} in ${C} (2026)` : `${treatment.name} in ${C}`}
          </h1>

          {answer ? (
            <div style={{ background: '#fff', borderRadius: 14, padding: '14px 16px', borderLeft: `5px solid ${ORANGE}` }}>
              <p style={{ margin: '0 0 8px', fontSize: 16, lineHeight: 1.6, color: INK }}>
                <strong>{answer.bold}</strong>{answer.rest}
              </p>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748B', lineHeight: 1.45 }}>
                Typical range at dental clinics in large Indian cities, from public clinic price lists (Dec 2026). Not a quote: your dentist confirms the fee after a check-up.
              </p>
            </div>
          ) : (
            <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: 15, margin: 0 }}>
              {total} dentist{total === 1 ? '' : 's'} in {C} offer this{stats ? `, published fees from ${inr(stats.min)}` : ''}.
            </p>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <Link href={allLink} style={{ flex: '1 1 150px', textAlign: 'center', padding: '12px 10px', borderRadius: 10, background: BLUE, color: '#fff', fontWeight: 800, fontSize: 14 }}>
              See {total} Dentist{total === 1 ? '' : 's'}
            </Link>
            <a href="#fees" style={{ flex: '1 1 150px', textAlign: 'center', padding: '12px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.3)', color: '#fff', fontWeight: 800, fontSize: 14 }}>
              Compare Published Fees
            </a>
          </div>
        </div>
      </section>

      <main style={{ background: 'var(--bg)', padding: '16px 12px 40px' }}>
        <div className="container" style={{ maxWidth: 860 }}>

          {/* COST BY TYPE */}
          {g && (
            <div style={sec}>
              <h2 style={h2}>{g.costHeading}</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>{g.costColumn}</th><th style={th}>Typical cost</th></tr></thead>
                <tbody>
                  {g.costs.map(([k, v]) => (
                    <tr key={k}><td style={td}>{k}</td><td style={{ ...td, fontWeight: 700, color: INK, whiteSpace: 'nowrap' }}>{v}</td></tr>
                  ))}
                </tbody>
              </table>
              <p style={note}>{g.costNote}</p>
            </div>
          )}

          {/* WHAT THIS CITY'S DENTISTS PUBLISH */}
          <div id="fees" style={{ ...sec, scrollMarginTop: 80 }}>
            <h2 style={h2}>Fees {C} Dentists Publish on dentistIN</h2>
            {stats ? (
              <>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <div style={{ flex: 1, background: '#F1F5F9', borderRadius: 10, padding: 10 }}>
                    <strong style={{ display: 'block', fontSize: 20, color: BLUE }}>{stats.n} of {total}</strong>
                    <span style={{ fontSize: 12.5, color: '#475569' }}>dentists publish a fee</span>
                  </div>
                  <div style={{ flex: 1, background: '#F1F5F9', borderRadius: 10, padding: 10 }}>
                    <strong style={{ display: 'block', fontSize: 20, color: BLUE }}>{inr(stats.median)}</strong>
                    <span style={{ fontSize: 12.5, color: '#475569' }}>typical starting fee</span>
                  </div>
                </div>
                {feeAreas.length > 0 && (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead><tr><th style={th}>Area</th><th style={th}>Published fees</th><th style={th}>Dentists</th></tr></thead>
                    <tbody>
                      {feeAreas.map(a => (
                        <tr key={a.slug}>
                          <td style={td}>
                            {isLive(a.id)
                              ? <Link href={`/area/${a.slug}/${slug}`} style={{ color: BLUE, fontWeight: 600 }}>{a.name}</Link>
                              : a.name}
                          </td>
                          <td style={td}>{range(a)}</td>
                          <td style={td}>{a.n}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : (
              <p style={{ ...p, marginBottom: 0 }}>
                {total > 0
                  ? `None of the ${total} ${C} dentists offering this have published a fee yet. Ask the clinic for a written quote after the check-up.`
                  : `No ${C} dentists list this treatment yet.`}
              </p>
            )}
            {dropped > 0 && (
              <p style={note}>
                {dropped} fee{dropped === 1 ? '' : 's'} under {inr(floor)} {dropped === 1 ? 'is' : 'are'} left out because {dropped === 1 ? 'it looks' : 'they look'} like a consultation charge, not a full {g?.short ?? 'treatment'} fee.
              </p>
            )}
          </div>

          {/* DENTISTS: short, fair-ordered list */}
          <div style={sec}>
            <h2 style={h2}>Dentists Offering {treatment.name} in {C}</h2>
            {cards.length > 0 ? (
              <>
                <p style={{ ...note, margin: '0 0 12px' }}>
                  Dentists who publish a fee are shown first. The order changes every day; nobody is pinned on top.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {cards.map(d => (
                    <DentistResultCard key={d.id} dentist={d as unknown as ResultDentist} treatmentNote={noteFor(d)} />
                  ))}
                </div>
                {total > cards.length && (
                  <Link href={allLink} style={{ display: 'block', textAlign: 'center', marginTop: 14, padding: 12, borderRadius: 10, border: `1.5px solid ${BLUE}`, color: BLUE, fontWeight: 800, fontSize: 14 }}>
                    See All {total} {treatment.name} Dentists →
                  </Link>
                )}
              </>
            ) : (
              <>
                <p style={p}>We&apos;re still adding dentists for this treatment in {C}.</p>
                <Link href="/dentists" style={{ color: BLUE, fontWeight: 700 }}>Browse all {C} dentists →</Link>
              </>
            )}
          </div>

          {/* EXPLAINERS */}
          {g?.sections.map(s => (
            <div key={s.h} style={sec}>
              <h2 style={h2}>{s.h}</h2>
              {s.p.map((t, i) => <p key={i} style={i === s.p.length - 1 ? { ...p, marginBottom: 0 } : p}>{t}</p>)}
            </div>
          ))}

          {/* FAQ */}
          <div style={sec}>
            <h2 style={h2}>Frequently Asked Questions</h2>
            <AreaFAQAccordion items={faqs} />
          </div>

          {/* WHERE THE FEES COME FROM: neutral, no reviewer byline. */}
          <div style={{ ...sec, background: '#F1F5F9' }}>
            <h2 style={{ ...h2, fontSize: 18 }}>Where These Fees Come From</h2>
            <p style={{ ...p, marginBottom: 0 }}>
              Published fees come from dentists listed on dentistIN in {C}, as of {todayIST()}.
              {g ? ' Typical ranges come from public price lists of dental clinics in large Indian cities (Dec 2026).' : ''}
              {' '}No single dentist wrote, reviewed or endorses this page. Always confirm the fee with your clinic.
            </p>
          </div>

          {/* OTHER TREATMENTS */}
          {others.length > 0 && (
            <div style={sec}>
              <h2 style={{ ...h2, fontSize: 18 }}>Other Treatments in {C}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {others.map(t => (
                  <Link key={t.slug} href={`/treatment/${t.slug}`} style={{ padding: '8px 14px', borderRadius: 999, background: '#E7F0FE', color: BLUE, fontSize: 13.5, fontWeight: 700 }}>
                    {t.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* FOR DENTISTS */}
          <div style={{ ...sec, background: NAVY, border: 'none', textAlign: 'center' }}>
            <h2 style={{ ...h2, color: '#fff', fontSize: 17 }}>Do you offer {treatment.name.toLowerCase()} in {C}?</h2>
            <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.75)', margin: '0 0 14px' }}>
              List your clinic free and publish your fee so patients can compare.
            </p>
            <Link href="/for-dentists/register" style={{ display: 'inline-block', padding: '11px 20px', background: BLUE, color: '#fff', borderRadius: 10, fontSize: 14, fontWeight: 700 }}>
              List Your Clinic Free →
            </Link>
          </div>
        </div>
      </main>

      <footer style={{ background: '#0A1628', padding: '32px 20px 24px', color: 'rgba(255,255,255,0.6)' }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Link href="/" style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, color: '#fff', fontSize: 15 }}>{city.domain}</Link>
            <div style={{ display: 'flex', gap: 20 }}>
              <Link href="/dentists" style={{ fontSize: 13 }}>Find Dentists</Link>
              <Link href="/for-dentists" style={{ fontSize: 13 }}>For Dentists</Link>
              <Link href="/about" style={{ fontSize: 13 }}>About</Link>
            </div>
            <p style={{ fontSize: 13 }}>© {new Date().getFullYear()} {city.domain}</p>
          </div>
        </div>
      </footer>
    </>
  )
}
