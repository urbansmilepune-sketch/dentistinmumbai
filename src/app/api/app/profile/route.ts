// /api/app/profile  (React Native app, Dec 2026)
// GET  → the clinic profile fields patients see, plus photos and the public link.
// POST → save them. Same dentists columns and rules as the dashboard's
// Profile page (WhatsApp blank = same as phone, up to 5 "why choose us"
// points), through RLS as the dentist. Photos upload through the existing
// /api/cloudinary/upload route.
import { NextRequest, NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'
import { clinicSignatureUrl } from '@/lib/currentDentist'
import { getCityBySlug } from '@/config/cities'

export const dynamic = 'force-dynamic'

const COLS = 'slug, city, name, gender, maps_embed, sub_area, clinic_logo_url, stamp_updated_at, areas(name), clinic_name, qualifications, degree, experience_years, bio, phone, whatsapp, website, address, consultation_fee, mci_number, emi_available, languages, specialties, why_choose_us, profile_photo, cover_photo'
const LANGUAGES = ['English', 'Hindi', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Kannada', 'Bengali', 'Urdu']
const SPECIALTIES = ['General Dentistry', 'Orthodontics', 'Endodontics', 'Periodontology', 'Prosthodontics', 'Oral Surgery', 'Pediatric Dentistry', 'Cosmetic Dentistry', 'Implantology', 'Oral Medicine']
const GENDERS = ['male', 'female', 'other', 'prefer not to say']
const DEGREES = ['BDS', 'BDS + MDS', 'BDS + Fellowship', 'MDS Specialist', 'BDS + Diploma', 'MDS (Orthodontics)', 'MDS (Prosthodontics)', 'MDS (Oral Surgery)', 'MDS (Periodontology)', 'MDS (Endodontics)', 'MDS (Pediatric Dentistry)', 'MDS (Oral Medicine)']

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const { data: row, error } = await c.supabase.from('dentists').select(COLS).eq('id', c.dentist.id).maybeSingle()
  // signature_url is private to signed-in users (18 Dec 2026): read it through
  // clinic_signature_url(), which answers only for this clinic.
  const data = row ? { ...(row as Record<string, unknown>), signature_url: await clinicSignatureUrl(c.supabase, c.dentist.id) } : row
  if (error || !data) return fail('Could not load your profile. Please try again.', 500)
  const d = data as Record<string, unknown>
  const s = (k: string) => (d[k] == null ? '' : String(d[k]))
  return NextResponse.json({
    profile: {
      name: s('name'), clinicName: s('clinic_name'), degree: s('degree'), qualifications: s('qualifications'),
      experienceYears: s('experience_years'), bio: s('bio'), phone: s('phone'), whatsapp: s('whatsapp'), website: s('website'),
      address: s('address'), consultationFee: s('consultation_fee'), mciNumber: s('mci_number'), emi: d.emi_available === true,
      languages: (d.languages as string[]) || [], specialties: (d.specialties as string[]) || [], whyChooseUs: (d.why_choose_us as string[]) || [],
      gender: s('gender'),
    },
    // Location and Clinic Branding (4 Dec 2026): shown in the app's Edit Clinic Profile.
    location: { mapsSaved: !!d.maps_embed, area: ((Array.isArray(d.areas) ? (d.areas as Array<{ name?: string }>)[0]?.name : (d.areas as { name?: string } | null)?.name) || s('sub_area')) || null },
    branding: { logo: (d.clinic_logo_url as string) || null, signature: (d.signature_url as string) || null, stampAt: (d.stamp_updated_at as string) || null },
    photo: (d.profile_photo as string) || null, cover: (d.cover_photo as string) || null,
    publicUrl: d.slug ? `https://${getCityBySlug(d.city as string).domain}/dentist/${d.slug}` : null,
    options: { languages: LANGUAGES, specialties: SPECIALTIES, degrees: DEGREES, genders: GENDERS },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

function digits(v: string) { return v.replace(/\D/g, '').slice(-10) }

export async function POST(request: NextRequest) {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, [])) return fail('Only the clinic owner can open this.', 403)
  const b = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!b) return fail('Nothing to save.', 400)
  const str = (k: string, n: number) => String(b[k] ?? '').trim().slice(0, n)
  const name = str('name', 120)
  if (name.length < 2) return fail('Add your name.', 400)
  const phone = str('phone', 20)
  const wa = str('whatsapp', 20)
  const int = (k: string) => { const v = str(k, 9); if (!v) return null; const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : NaN }
  const exp = int('experienceYears'), fee = int('consultationFee')
  if (Number.isNaN(exp) || Number.isNaN(fee)) return fail('Experience and fee must be numbers.', 400)
  const pick = (k: string, allowed: string[]) => (Array.isArray(b[k]) ? (b[k] as unknown[]).map(String).filter(x => allowed.includes(x)) : [])
  const degree = str('degree', 60)
  const { data, error } = await c.supabase.from('dentists').update({
    name, clinic_name: str('clinicName', 160), degree: DEGREES.includes(degree) ? degree : null, qualifications: str('qualifications', 300),
    experience_years: exp, bio: str('bio', 3000), phone,
    // Blank or same number = WhatsApp on the same phone, like the dashboard.
    whatsapp: !wa || digits(wa) === digits(phone) ? phone : wa,
    website: str('website', 300), address: str('address', 500), consultation_fee: fee, mci_number: str('mciNumber', 60),
    emi_available: b.emi === true, languages: pick('languages', LANGUAGES), specialties: pick('specialties', SPECIALTIES),
    why_choose_us: (Array.isArray(b.whyChooseUs) ? (b.whyChooseUs as unknown[]) : []).map(x => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 5),
    // Only when sent, so app builds from before 4 Dec 2026 don't clear it.
    ...('gender' in b ? { gender: GENDERS.includes(str('gender', 30).toLowerCase()) ? str('gender', 30).toLowerCase() : null } : {}),
  }).eq('id', c.dentist.id).select('id')
  if (error || !data?.length) return fail('Could not save your profile. Please try again.', 500)
  return NextResponse.json({ ok: true })
}
