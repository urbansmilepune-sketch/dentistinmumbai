import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import OpeningNotifyForm from '@/components/opening/OpeningNotifyForm'
import { NATIONAL_ORIGIN, type CityConfig } from '@/config/cities'

// Homepage for a city site with no dentists listed yet (Ashish, 16 Dec 2026,
// first-visit review). Before this, an empty city showed the full search
// homepage ("Find the Best Dentist in <City>", "Registration Checked") and a
// patient's search found nobody. Now it says honestly that dentists are
// coming, keeps the patient's WhatsApp number for when they join, and asks
// local dentists to list their clinic.
//
// Wording is Ashish's own pick: headline "Real Dentists in <City>, Coming
// Soon", subheadline "Book with a verified dentist near you, soon".
// City sites that have dentists are not touched (Ashish: "dont change
// anything in city website which has dentist").

const INK = '#0F172A'
const BLUE = '#1877F2'
const ORANGE = '#EF8232'

export default function CityOpeningHome({ city, areas }: { city: CityConfig; areas: string[] }) {
  return (
    <>
      <SiteHeader city={city} hideSearch patientOnly />
      <main className="op">
        <div className="op-grid">
          <section className="op-main" aria-labelledby="op-title">
            <span className="op-tag">Opening in {city.cityName}</span>
            <h1 id="op-title">Real Dentists in {city.cityName}, Coming Soon</h1>
            <p className="op-lead">Book with a verified dentist near you, soon.</p>

            <div className="op-card">
              <h2>Need a dentist in {city.cityName}?</h2>
              <p>Leave your WhatsApp number. We message you once dentists in your area join. No spam.</p>
              <OpeningNotifyForm citySlug={city.citySlug} areas={areas} />
            </div>
          </section>

          <aside className="op-dentist" aria-labelledby="op-dentist-title">
            <span className="op-dtag">For dentists in {city.cityName}</span>
            <h2 id="op-dentist-title">Are you a dentist in {city.cityName}?</h2>
            <p>Be one of the first listed. Free, and you get the clinic app too: appointments, bills and prescriptions.</p>
            <Link className="op-btn" href="/for-dentists/register">List My Clinic Free</Link>
          </aside>
        </div>
      </main>

      <footer className="op-foot">
        <div className="op-wrap">
          {city.domain} is part of <a href={NATIONAL_ORIGIN}>dentistIN</a>
        </div>
      </footer>

      <style>{`
        .op{overflow-x:hidden;background:#fff;color:${INK}}
        .op-wrap{max-width:1120px;margin:0 auto;padding:0 20px}
        .op-grid{max-width:1120px;margin:0 auto;padding:32px 20px 40px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:48px;align-items:start}
        .op-main{display:flex;flex-direction:column;gap:14px}
        .op-tag{align-self:flex-start;font-size:13px;font-weight:700;background:#FDEBDD;color:#7C3A0A;border-radius:999px;padding:6px 12px}
        .op-main h1{font-family:var(--font-heading);font-size:48px;line-height:1.08;font-weight:800;letter-spacing:-.02em;margin:0;text-wrap:balance;color:${INK}}
        .op-lead{font-size:19px;line-height:1.5;color:#334155;margin:0}
        .op-card{margin-top:8px;border:1.5px solid #E2E8F0;border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:10px;max-width:560px}
        .op-card h2{font-size:19px;font-weight:700;margin:0;color:${INK}}
        .op-card>p{font-size:15.5px;line-height:1.5;color:#334155;margin:0}
        .op-form{display:grid;gap:10px}
        .op-field{display:grid;gap:4px;font-size:13px;font-weight:600;color:#334155}
        .op-field select,.op-field input{font:inherit;font-size:16px;font-weight:500;color:${INK};background:#fff;border:1.5px solid #CBD5E1;border-radius:12px;padding:12px 14px;min-height:50px;box-sizing:border-box;width:100%}
        .op-wa{font:inherit;font-size:18px;font-weight:700;background:${BLUE};color:#fff;border:0;border-radius:12px;min-height:52px;cursor:pointer}
        .op-wa:disabled{opacity:.7}
        .op-wa:focus-visible,.op-btn:focus-visible{outline:3px solid ${INK};outline-offset:2px}
        .op-err{color:#B91C1C;font-size:14px;margin:0}
        .op-sent{background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;border-radius:12px;padding:14px;font-size:15px}
        .op-dentist{margin-top:44px;background:${INK};border-radius:22px;padding:32px;display:flex;flex-direction:column;gap:12px}
        .op-dtag{font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${ORANGE}}
        .op-dentist h2{font-size:28px;line-height:1.15;font-weight:800;color:#fff;margin:0}
        .op-dentist p{font-size:16px;line-height:1.5;color:#CBD5E1;margin:0}
        .op-btn{align-self:flex-start;display:inline-flex;align-items:center;min-height:52px;padding:0 26px;background:${ORANGE};color:${INK};font-weight:800;font-size:18px;border-radius:12px;text-decoration:none;margin-top:6px}
        .op-foot{background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 0;font-size:13px;color:#475569}
        .op-foot a{color:#0F5FCC;font-weight:700}
        @media (max-width:860px){
          .op-grid{grid-template-columns:1fr;gap:18px;padding:22px 16px 28px}
          .op-main h1{font-size:30px}
          .op-lead{font-size:17px}
          .op-card{padding:18px}
          .op-dentist{margin-top:0;padding:20px;border-radius:18px}
          .op-dentist h2{font-size:20px}
          .op-btn{align-self:stretch;justify-content:center}
        }
      `}</style>
    </>
  )
}
