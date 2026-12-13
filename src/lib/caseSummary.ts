// Plain one-paragraph text for meta tags and public pages: collapse
// whitespace, drop anything that looks like a phone number or email (case
// text is dentist-written and patient details must never go public), and
// cut on a word break. Used by the
// public case summary (/cases/[id]) and the public case library (/cases).
export function summaryText(raw: string | null | undefined, max: number): string {
  if (!raw) return ''
  let t = raw
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
    .replace(/(?:\+?\d[\d\s-]{8,}\d)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length > max) {
    t = t.slice(0, max)
    const cut = t.lastIndexOf(' ')
    t = (cut > max * 0.6 ? t.slice(0, cut) : t).replace(/[,;:.\s]+$/, '') + '…'
  }
  return t
}

/** An approved case goes to Google only when its public summary says
 *  something: 60+ characters of the dentist's description. One-line cases
 *  ("Immediate extraction 35 and 37...") stay viewable and linked, but
 *  noindex and out of the sitemap, so the case library isn't judged on
 *  thin pages (Dec 2026 SEO audit). */
export function isIndexableCase(description: string | null | undefined): boolean {
  return summaryText(description, 1000).length >= 60
}

/** Search title for a case. Short titles ("Implant", "IMPLANT") get the
 *  specialty and city so the result says what it is. */
export function caseSearchTitle(title: string, specialtyLabel: string | null, cityName: string | null): string {
  const t = title.trim()
  const lower = t.toLowerCase()
  const parts = [t]
  if (t.length < 30 && specialtyLabel && !lower.includes(specialtyLabel.toLowerCase())) parts.push(`${specialtyLabel} case`)
  const head = parts.join(': ')
  const withCity = cityName && !lower.includes(cityName.toLowerCase()) ? `${head}, ${cityName}` : head
  return `${withCity} | DentistIn India`
}
