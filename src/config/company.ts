// The legal entity behind every DentistIn site. Shown in the
// dentistinindia.in footer, /about, /contact, /privacy and /terms so the
// domain is visibly tied to the company (Apple Developer org enrolment
// checks this, Dec 2026). Don't add an LLPIN or other registration numbers
// here unless Ashish supplies them.
export const COMPANY = {
  legalName: 'Dentaura Prime LLP',
  addressLines: ['Office No 105, S No 123/1/1, W Biz', 'Wakad, Pune 411057', 'Maharashtra, India'],
  street: 'Office No 105, S No 123/1/1, W Biz, Wakad',
  locality: 'Pune',
  region: 'Maharashtra',
  postalCode: '411057',
  country: 'IN',
  email: 'developer@dentistinindia.in',
  phoneDisplay: '+91 92720 97210',
  phoneHref: 'tel:+919272097210',
} as const

// dentistIN's own social profiles (not a clinic's), used as schema.org
// sameAs so Google and AI tools tie the pages to the brand. Supplied by
// Ashish, 14 Dec 2026. Add LinkedIn / Instagram / YouTube here when ready.
export const COMPANY_SOCIAL_LINKS: string[] = [
  'https://www.facebook.com/profile.php?id=61589427223917',
  'https://www.instagram.com/dentistin.ig/',
]

export const COMPANY_ADDRESS_ONE_LINE = COMPANY.addressLines.join(', ')

/** Domain, brand, origin and contact email for the legal pages (/privacy,
 *  /terms, /contact). On dentistinindia.in these must name the national
 *  domain, not the Mumbai fallback that getCityBySlug() returns there. */
export function legalSite(
  city: { domain: string; cityName: string },
  national: boolean,
  cityBrand: { name: string; tld: string; origin: string },
) {
  if (national) {
    return {
      domain: 'dentistinindia.in',
      area: 'cities across India',
      brandName: 'DentistIn',
      brandTld: 'India.in',
      origin: 'https://dentistinindia.in',
      email: COMPANY.email,
      national: true,
    }
  }
  return {
    domain: city.domain,
    area: city.cityName,
    brandName: cityBrand.name,
    brandTld: cityBrand.tld,
    origin: cityBrand.origin,
    email: `admin@${city.domain}`,
    national: false,
  }
}
