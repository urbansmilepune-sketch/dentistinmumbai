import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getCityBySlug, NATIONAL_ORIGIN, LIVE_CITY_CONFIGS } from '@/config/cities'
import TickerBar from './TickerBar'
import ProgressBar from './ProgressBar'
import HeroButtons from './HeroButtons'
import RememberRef from '@/components/RememberRef'
import MetaPixel from '@/components/MetaPixel'
import NationalForDentists from '@/components/national/NationalForDentists'

const UNLOCK_AT = 250

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const h = await headers()
  if (h.get('x-is-national') === '1') {
    const title = 'List Your Clinic on India\'s Dental Network | Dentist In India'
    const description = 'State Dental Council-verified directory across 13 live cities with zero commission. Pick your city, register in 5 minutes, go live in 24 hours.'
    const url = `${NATIONAL_ORIGIN}/for-dentists`
    return {
      title: { absolute: title }, description,
      alternates: { canonical: url },
      openGraph: { title, description, url, siteName: 'dentistinindia.in', type: 'website', locale: 'en_IN' },
      twitter: { card: 'summary', title, description },
    }
  }
  const supabase = await createClient()
  const city = getCityBySlug(h.get('x-city-slug'))
  const { count } = await supabase
    .from('dentists')
    .select('id', { count: 'exact', head: true })
    .eq('is_active', true)
    .eq('city', city.citySlug)
  const listedCount = count || 0
  const title = `List Your Dental Clinic Free | ${city.domain}`
  const description = `Join ${listedCount} dentists already listed on ${city.cityName}'s fastest growing dental directory. Free forever. No commission. Get patient enquiries from day 1.`
  const url = `https://${city.domain}/for-dentists`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title, description, url,
      siteName: city.domain,
      type: 'website',
      locale: 'en_IN',
    },
    twitter: { card: 'summary', title, description },
  }
}

export default async function ForDentistsPage() {
  const h = await headers()
  // National parent gets the city-picker landing: pricing tiers + a
  // dropdown that routes the dentist to their city's registration form.
  // Per-city /for-dentists stays unchanged for the 13 live city domains.
  if (h.get('x-is-national') === '1') {
    return <><RememberRef /><MetaPixel /><NationalForDentists /></>
  }
  const supabase = await createClient()
  const city = getCityBySlug(h.get('x-city-slug'))

  const [{ count }, { data: areas }] = await Promise.all([
    supabase.from('dentists').select('id', { count: 'exact', head: true }).eq('is_active', true).eq('city', city.citySlug),
    supabase.from('areas').select('name').eq('city', city.citySlug).order('name'),
  ])

  const listedCount = count || 0
  const spotsLeft = Math.max(0, UNLOCK_AT - listedCount)
  const pct = Math.min((listedCount / UNLOCK_AT) * 100, 100)
  const areaNames = (areas || []).map(a => a.name)

  const WHY_CARDS = [
    { icon: '📅', title: 'Smart Appointments',     desc: 'Walk-in, scheduled, state-machine flow — every booking moves through the right status automatically.' },
    { icon: '🦷', title: 'EMR & Prescriptions',    desc: 'Reusable templates, clickable chief-complaint chips, medications and procedures in one form.' },
    { icon: '💰', title: 'Billing & Invoices',     desc: 'Generate professional PDF invoices, track payments, send WhatsApp reminders for dues.' },
    { icon: '👥', title: 'Patient Records',        desc: 'Full PMS — visit notes, treatment plans, dental chart, X-ray vault, medical history.' },
    { icon: '📊', title: 'Analytics',              desc: 'Profile views, WhatsApp clicks, booking-to-show rates, engagement funnels — all visualised.' },
    { icon: '📲', title: 'WhatsApp Native',        desc: '24-hour reminders, post-visit summaries, payment-due nudges — every patient touchpoint, one tap.' },
  ]

  const FEATURES = [
    { icon: '📋', title: 'Full Clinic Profile' },
    { icon: '📅', title: 'Appointment Booking' },
    { icon: '📞', title: 'Direct Contact Buttons' },
    { icon: '🗺️', title: 'Google Maps Integration' },
    { icon: '⭐', title: 'Patient Reviews' },
    { icon: '📸', title: 'Photo Gallery' },
    { icon: '📊', title: 'Dashboard Analytics' },
    { icon: '🔔', title: 'Instant Lead Alerts' },
  ]

  const STEPS = [
    { num: '01', title: 'Fill the Registration Form', desc: 'Share your name, clinic details, area, State Dental Council registration. Takes 3 minutes.', tag: 'Takes 3 minutes' },
    { num: '02', title: 'Our Team Reviews & Verifies', desc: 'We verify your State Dental Council registration. Takes up to 24 hours.', tag: 'Within 24 hours' },
    { num: '03', title: 'We Build Your Profile', desc: 'We create your complete profile — hours, treatments, photos, map pin, booking.', tag: 'We do this for you' },
    { num: '04', title: 'Go Live & Start Getting Patients', desc: 'Profile goes live, indexed by Google, visible to thousands of patients.', tag: 'Immediate' },
  ]

  const TESTIMONIALS = [
    { name: 'Dr. Rahul Mehta', clinic: 'Mehta Advanced Dentistry', area: 'Andheri', text: 'Listed in 10 minutes and got my first patient enquiry the same week.' },
    { name: 'Dr. Priya Sharma', clinic: 'Sharma Dental Studio', area: 'Bandra', text: 'Completely free and the setup was very easy. My clinic now shows up when people search for dentists in Bandra.' },
    { name: 'Dr. Sneha Kulkarni', clinic: 'Kulkarni Dental Care', area: 'Powai', text: 'The dashboard shows exactly how many people viewed my profile and clicked WhatsApp.' },
  ]

  // Six-card "Why Choose DentistIn?" grid. Distinct from WHY_CARDS (which
  // sells the practice-management suite) — these are the higher-level
  // platform promises a dentist evaluating us in 5 seconds needs to see:
  // it's free, it makes you discoverable, setup is instant. Order is
  // deliberate: money objection first, then product depth, then SEO,
  // then frictionless onboarding.
  const PLATFORM_BENEFITS = [
    { icon: '🆓', title: 'Free Forever',           desc: 'No listing fees, no commission on bookings.' },
    { icon: '📊', title: 'Smart Dashboard',        desc: 'Manage appointments, patients, billing in one place.' },
    { icon: '📈', title: 'Get Discovered',         desc: 'Appear in Google search when patients look for dentists nearby.' },
    { icon: '⚡', title: 'Go Live in 2 Minutes',   desc: 'Register and your profile is live instantly.' },
    { icon: '🦷', title: 'Built for Indian Dentists', desc: 'Designed specifically for dental clinics in India.' },
    { icon: '📱', title: 'Mobile-Friendly',        desc: 'Patients find and book you from their phones.' },
  ]

  const OBJECTION_BUSTERS = [
    { title: 'Zero Commission',     desc: 'Keep 100% of every appointment fee. We never take a cut.' },
    { title: 'No app needed',       desc: 'Patients book via WhatsApp or web — no downloads, no friction.' },
    { title: '5 minute setup',      desc: 'Your profile is ready to go live instantly.' },
    { title: 'Free Forever',        desc: 'Basic listing costs nothing. No credit card needed.' },
    { title: 'Your Data Stays Yours', desc: 'We never sell or share your patient data.' },
    { title: 'Full PMS Included',   desc: 'Appointments, prescriptions, billing — all in one place.' },
    { title: 'Multi-City Presence', desc: 'List on all 13 city websites automatically.' },
  ]

  const CITY_PILLS = LIVE_CITY_CONFIGS.map(c => c.cityName)

  const FAQS = [
    { q: 'Is DentistIn really free?', a: 'Yes. Your listing, profile, booking page, and the full practice management suite — appointments, EMR, billing, communications, analytics — are completely free for founding members. No credit card required.' },
    { q: 'How long does setup take?', a: 'Most dentists complete their profile in under 5 minutes. We pre-fill your details from registration — just add your photo and you’re live.' },
    { q: 'Will I get patient enquiries immediately?', a: 'Most dentists receive their first enquiry within 2 weeks of completing their profile. Dentists with photos and reviews get 5x more enquiries.' },
    { q: 'Do I need to download any app?', a: 'No app needed — for you or your patients. Everything works through your browser. Patients can book via WhatsApp link with a single tap.' },
    { q: 'Can I import my existing patient records?', a: 'Yes! You can upload photos of your clinic register or export from other software. Our team will migrate your data within 48 hours.' },
    { q: 'What if I want to cancel?', a: 'There is no contract or lock-in. You can remove your listing anytime. Your patient data export is always available.' },
    { q: 'Is my patient data safe?', a: 'Yes. All data is encrypted and stored securely in India. We never share or sell your data to third parties. You own your patient records completely.' },
  ]

  return (
    <>
      <RememberRef />
      <MetaPixel />
      {/* Ticker */}
      <TickerBar listedCount={listedCount} spotsLeft={spotsLeft} cityName={city.cityName} areaCount={areaNames.length} />

      {/* NAV */}
      <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
        <nav className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 68 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center' }}>
            <img src={city.logoPath} alt={city.domain} style={{ height: 56, width: 'auto', display: 'block' }} />
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link href="/dentists" style={{ padding: '8px 16px', fontWeight: 500, fontSize: 14, color: 'var(--text-secondary)' }}>For Patients →</Link>
            <Link href="/for-dentists/login" style={{ padding: '8px 18px', fontWeight: 600, fontSize: 14, color: 'var(--blue)', border: '1.5px solid var(--blue)', borderRadius: 8 }}>Dentist Login</Link>
          </div>
        </nav>
      </header>

      {/* HERO */}
      <section style={{ background: 'linear-gradient(135deg, #1877F2 0%, #1877F2 50%, #1877F2 100%)', padding: '72px 20px 80px', position: 'relative', overflow: 'hidden' }}>
        <div aria-hidden="true" style={{ position: 'absolute', top: -100, right: -100, width: 500, height: 500, background: 'rgba(255,255,255,0.03)', borderRadius: '50%' }} />
        <div aria-hidden="true" style={{ position: 'absolute', bottom: -80, left: '5%', width: 300, height: 300, background: 'rgba(255,255,255,0.03)', borderRadius: '50%' }} />

        <div className="container" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          {/* Platform badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 20px', background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: 40, marginBottom: 28 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#FBBF24', animation: 'pulse 2s infinite' }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#FDE68A' }}>🏆 {city.cityName}&apos;s #1 Dental Practice Platform</span>
          </div>

          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(2rem, 5vw, 3.25rem)', color: '#fff', maxWidth: 680, marginBottom: 20, lineHeight: 1.15 }}>
            List Free.<br />Manage <span style={{ color: '#FBBF24' }}>Everything.</span>
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: 18, maxWidth: 620, marginBottom: 48, lineHeight: 1.7 }}>
            Patients find you on Google. You manage appointments, EMR, billing, prescriptions, and WhatsApp — all in one place. Free forever.
          </p>

          {/* Progress bar */}
          <div style={{ width: '100%', maxWidth: 540, marginBottom: 36 }}>
            <ProgressBar listedCount={listedCount} spotsLeft={spotsLeft} pct={pct} />
          </div>

          {/* CTA buttons */}
          <div id="register" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
            <HeroButtons listedCount={listedCount} areaNames={areaNames} cityName={city.cityName} citySlug={city.citySlug} />
          </div>
        </div>
      </section>

      {/* TRUST BAR */}
      <section style={{ background: 'var(--blue-light)', padding: '20px', borderBottom: '1px solid #BFDBFE' }}>
        <div className="container">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 24 }}>
            {['No credit card required', 'Profile live within 24 hours', 'Direct booking from your profile', 'No commission on appointments'].map(item => (
              <span key={item} style={{ fontSize: 14, fontWeight: 600, color: 'var(--blue-dark)' }}>✅ {item}</span>
            ))}
          </div>
        </div>
      </section>

      {/* WHY LIST */}
      <section style={{ padding: '80px 20px', background: '#fff' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Why List on {city.domain}</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', maxWidth: 560, margin: '0 auto' }}>
              Patients in {city.cityName} are searching. Make sure they find you.
            </h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
            {WHY_CARDS.map(card => (
              <div key={card.title} style={{ padding: '24px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 16 }}>
                <div style={{ fontSize: 32, marginBottom: 14 }}>{card.icon}</div>
                <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17, marginBottom: 8 }}>{card.title}</h3>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7 }}>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOUNDING PERKS */}
      <section style={{ padding: '80px 20px', background: 'linear-gradient(135deg, #0A1628 0%, #1877F2 100%)' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ color: '#FBBF24', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Founding Member Exclusive</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', color: '#fff', maxWidth: 500, margin: '0 auto' }}>
              Why List Now — Not Later
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 20, marginBottom: 56 }}>
            {[
              { icon: '🏅', title: 'Permanent Founding Member Status', desc: 'Badge visible to all patients forever — signals trust and seniority on the platform.' },
              { icon: '📈', title: 'Priority Placement', desc: 'Ahead of dentists who list later, always — in search results, area pages, and recommendations.' },
              { icon: '💰', title: 'Free Forever Guarantee', desc: 'Basic profile stays free whatever pricing we introduce for future members.' },
              { icon: '🎤', title: 'Input on New Features', desc: 'Consulted before new features go live — you help shape the product.' },
            ].map(perk => (
              <div key={perk.title} style={{
                padding: '24px', borderRadius: 16,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.12)',
                backdropFilter: 'blur(8px)',
              }}>
                <div style={{ fontSize: 32, marginBottom: 14 }}>{perk.icon}</div>
                <div style={{ display: 'inline-block', fontSize: 10, fontWeight: 700, color: '#92400E', background: '#FEF3C7', padding: '2px 8px', borderRadius: 20, marginBottom: 10, border: '1px solid #FDE68A' }}>🏅 FOUNDING MEMBER</div>
                <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, color: '#fff', marginBottom: 8 }}>{perk.title}</h3>
                <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.65)', lineHeight: 1.7 }}>{perk.desc}</p>
              </div>
            ))}
          </div>

          {/* Second progress bar */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
            <ProgressBar listedCount={listedCount} spotsLeft={spotsLeft} pct={pct} showButton={false} />
            <HeroButtons listedCount={listedCount} areaNames={areaNames} orange cityName={city.cityName} citySlug={city.citySlug} />
          </div>
        </div>
      </section>

      {/* WHAT'S INCLUDED */}
      <section style={{ padding: '80px 20px', background: 'var(--bg)' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>What's Included</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', marginBottom: 12 }}>Everything in Your Free Profile</h2>
            <p style={{ color: 'var(--muted)', fontSize: 16, maxWidth: 480, margin: '0 auto' }}>No stripped-down free tier. Full profile. All features. No credit card.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14, maxWidth: 720, margin: '0 auto' }}>
            {FEATURES.map(f => (
              <div key={f.title} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', background: '#fff', border: '1px solid var(--border)', borderRadius: 12 }}>
                <span style={{ fontSize: 24, flexShrink: 0 }}>{f.icon}</span>
                <div style={{ flex: 1 }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{f.title}</span>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#065F46', background: '#DCFCE7', padding: '2px 8px', borderRadius: 20, flexShrink: 0 }}>FREE</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE DENTISTIN — six-card SaaS-style benefits grid. White
          background, blue icon chip, plain title + description. Sits between
          "What's Included" and "How It Works" so a dentist who's just seen
          the feature list gets the higher-level reasons-to-choose-us before
          being walked through onboarding. */}
      <section style={{ padding: '80px 20px', background: '#fff' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Why Choose DentistIn?</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', maxWidth: 560, margin: '0 auto' }}>
              Everything a modern Indian dental clinic needs
            </h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18, maxWidth: 1000, margin: '0 auto' }}>
            {PLATFORM_BENEFITS.map(card => (
              <div key={card.title} style={{ padding: '26px 22px', background: '#fff', border: '1px solid var(--border)', borderRadius: 16, boxShadow: '0 1px 2px rgba(15,25,35,0.04)' }}>
                <div style={{ width: 48, height: 48, borderRadius: 12, background: 'var(--blue-light)', color: 'var(--blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, marginBottom: 14 }}>{card.icon}</div>
                <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17, marginBottom: 6, color: 'var(--text)' }}>{card.title}</h3>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7 }}>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section style={{ padding: '80px 20px', background: '#fff' }}>
        <div className="container" style={{ maxWidth: 680 }}>
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>How It Works</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)' }}>Listed in Under 10 Minutes</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {STEPS.map((step, i) => (
              <div key={step.num} style={{ display: 'flex', gap: 20, position: 'relative' }}>
                {/* Connector line */}
                {i < STEPS.length - 1 && (
                  <div style={{ position: 'absolute', left: 24, top: 52, bottom: -20, width: 2, background: 'var(--border)', zIndex: 0 }} />
                )}
                {/* Step number */}
                <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--blue)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, flexShrink: 0, position: 'relative', zIndex: 1 }}>
                  {step.num}
                </div>
                <div style={{ paddingBottom: 36 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17 }}>{step.title}</h3>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--blue)', background: 'var(--blue-light)', padding: '2px 10px', borderRadius: 20, whiteSpace: 'nowrap' }}>{step.tag}</span>
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7 }}>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section style={{ padding: '80px 20px', background: 'var(--bg)' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Dentists Love It</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)' }}>What Founding Members Say</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20 }}>
            {TESTIMONIALS.map(t => (
              <div key={t.name} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: '24px' }}>
                <div style={{ color: '#F59E0B', fontSize: 18, marginBottom: 12 }}>★★★★★</div>
                <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 20, fontStyle: 'italic' }}>"{t.text}"</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>👨‍⚕️</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, fontFamily: 'var(--font-heading)' }}>{t.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{t.clinic} · {t.area}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY DENTISTIN */}
      <section style={{ padding: '80px 20px', background: '#fff' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Why DentistIn?</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', maxWidth: 600, margin: '0 auto' }}>
              No commission. No lock-in. No catch.
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, maxWidth: 960, margin: '0 auto 48px' }}>
            {OBJECTION_BUSTERS.map(item => (
              <div key={item.title} style={{ display: 'flex', gap: 14, padding: '20px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 14 }}>
                <span style={{ fontSize: 22, flexShrink: 0, lineHeight: 1.2 }}>✅</span>
                <div>
                  <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{item.title}</h3>
                  <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Social-proof bar */}
          <div style={{ maxWidth: 960, margin: '0 auto', padding: '28px 24px', background: 'var(--blue-light)', border: '1px solid #BFDBFE', borderRadius: 16, textAlign: 'center' }}>
            <p style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17, color: 'var(--blue-dark)', marginBottom: 16 }}>
              👥 Join 25+ dentists across Mumbai, Pune &amp; Nagpur already growing with DentistIn
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              {CITY_PILLS.map(name => (
                <span key={name} style={{ display: 'inline-block', padding: '6px 14px', background: '#fff', border: '1px solid #BFDBFE', borderRadius: 40, fontSize: 13, fontWeight: 600, color: 'var(--blue-dark)' }}>
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section style={{ padding: '80px 20px', background: 'var(--bg)' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <p style={{ color: 'var(--blue)', fontWeight: 600, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Frequently Asked</p>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.6rem, 3vw, 2.25rem)' }}>Your questions, answered</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {FAQS.map(faq => (
              <details key={faq.q} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 12, padding: '18px 22px' }}>
                <summary style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 16, cursor: 'pointer', listStyle: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                  <span>{faq.q}</span>
                  <span aria-hidden="true" style={{ fontSize: 20, color: 'var(--blue)', fontWeight: 400, flexShrink: 0 }}>+</span>
                </summary>
                <p style={{ marginTop: 12, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7 }}>{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section style={{ padding: '80px 20px', background: 'linear-gradient(135deg, #1877F2, #1877F2)', textAlign: 'center' }}>
        <div className="container" style={{ maxWidth: 600 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 20 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#FBBF24', animation: 'pulse 2s infinite' }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#FDE68A' }}>🏅 Founding Member Programme</span>
          </div>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'clamp(1.8rem, 4vw, 2.75rem)', color: '#fff', marginBottom: 16 }}>
            Your patients are searching right now.
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: 17, marginBottom: 36 }}>
            Join {listedCount} dentists already listed. Free forever. No catch.
          </p>
          <HeroButtons listedCount={listedCount} areaNames={areaNames} orange large cityName={city.cityName} citySlug={city.citySlug} />
        </div>
      </section>

      <style>{`@keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.5; transform: scale(0.8); } }`}</style>
    </>
  )
}

