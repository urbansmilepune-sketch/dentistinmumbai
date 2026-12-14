import { permanentRedirect } from 'next/navigation'
import { getCityBySlug, cityOrigin } from '@/config/cities'

// This used to be a "Medical Reviewer" author page. On the public site Dr.
// Manish Dighade is just another dentist (Ashish, 6 Nov + 14 Dec 2026), so no
// page presents him as the reviewer of other content. Old links go to his
// normal clinic profile on the Pune site.
const CLINIC_SLUG = 'urban-smile-orthodontic-and-dental-implant-centre'

export default function AuthorRedirect() {
  permanentRedirect(`${cityOrigin(getCityBySlug('pune'))}/dentist/${CLINIC_SLUG}`)
}
