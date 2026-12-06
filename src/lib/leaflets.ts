// Patient leaflets (6 Dec 2026, features dentists will love, batch 4).
//
// Standard aftercare sheets a clinic sends to a patient on WhatsApp or
// prints, with the clinic's own name, logo and phone. These are common,
// widely used post-care instructions written in plain words. They make no
// new medical claims and name no medicines or doses: the dentist edits any
// sheet to match how they practise, and their version is what gets sent.
// Safe for client components (no server imports).

import type { LeafletLang } from './leafletLangs/types'
import { hi } from './leafletLangs/hi'
import { mr } from './leafletLangs/mr'
import { kn } from './leafletLangs/kn'
import { te } from './leafletLangs/te'
import { ta } from './leafletLangs/ta'
import { bn } from './leafletLangs/bn'
import { pa } from './leafletLangs/pa'

export interface Leaflet {
  key: string
  title: string
  emoji: string
  intro: string
  points: string[]
  /** When to call the clinic. */
  call: string
}

const CALL_SURGERY = 'Call us if bleeding does not stop with pressure, swelling keeps growing after 3 days, you get a fever, or pain gets worse instead of better.'
const CALL_GENERAL = 'Call us if you have swelling, a fever, severe pain, or anything that worries you.'

export const LEAFLETS: Leaflet[] = [
  {
    key: 'extraction', title: 'After a Tooth Extraction', emoji: '🦷',
    intro: 'Your tooth has been removed. These steps help the area heal well.',
    points: [
      'Keep biting firmly on the gauze for 30 to 45 minutes, then throw it away gently.',
      'Do not spit, rinse or use a straw for the first 24 hours.',
      'Eat soft, cool food today and chew on the other side.',
      'No smoking or alcohol for at least 3 days.',
      'From tomorrow, rinse gently with warm salt water after meals.',
      'Keep brushing your other teeth, but avoid the extraction area for a day.',
      'Take only the medicines your dentist prescribed, exactly as written.',
      'A little oozing and mild swelling for 1 to 2 days is normal.',
    ],
    call: CALL_SURGERY,
  },
  {
    key: 'wisdom', title: 'After Wisdom Tooth Surgery', emoji: '🦷',
    intro: 'Your wisdom tooth surgery is done. Rest well today.',
    points: [
      'Bite on the gauze for 45 minutes. Replace it only if bleeding continues.',
      'Hold a cold pack on your cheek, 15 minutes on and 15 minutes off, for the first day.',
      'Sleep with your head raised on an extra pillow for 2 nights.',
      'Do not spit, rinse or use a straw for 24 hours.',
      'Eat soft food and drink plenty of water. Avoid very hot food today.',
      'No smoking or alcohol until your dentist says it is fine.',
      'Some swelling, stiffness and bruising for 3 to 5 days is normal.',
      'Come back on your review date to check healing or remove stitches.',
    ],
    call: CALL_SURGERY,
  },
  {
    key: 'rct', title: 'After Root Canal Treatment', emoji: '🪥',
    intro: 'Your root canal treatment has been done. The tooth may feel tender for a few days.',
    points: [
      'Do not eat until the numbness wears off, so you do not bite your cheek or tongue.',
      'Avoid chewing hard or sticky food on this tooth until the treatment is complete.',
      'Mild tenderness when biting for 2 to 3 days is normal.',
      'If a temporary filling was placed, a small part may wear away. That is fine.',
      'Brush and floss normally, gently around the tooth.',
      'Take only the medicines your dentist prescribed.',
      'A root-canal-treated tooth can break more easily. Get the crown done if advised.',
      'Keep your next appointment so the treatment can be finished.',
    ],
    call: CALL_GENERAL,
  },
  {
    key: 'filling', title: 'After a Filling', emoji: '✨',
    intro: 'Your tooth has been filled.',
    points: [
      'Wait until the numbness wears off before eating or drinking anything hot.',
      'Tooth-coloured fillings are set right away. You can eat once the numbness is gone.',
      'Some sensitivity to cold for a few days is common and usually settles.',
      'If your bite feels high or uneven after a day, call us for a quick adjustment.',
      'Brush twice a day and clean between your teeth daily.',
      'Cut down on sugary snacks and drinks between meals.',
    ],
    call: 'Call us if your bite feels high, or if pain or sensitivity gets worse instead of better.',
  },
  {
    key: 'scaling', title: 'After Cleaning (Scaling)', emoji: '🫧',
    intro: 'Your teeth have been cleaned.',
    points: [
      'Your gums may feel sore and bleed a little for 1 to 2 days.',
      'Teeth may feel sensitive to cold for a few days. A sensitivity toothpaste can help.',
      'Gaps between teeth may feel larger. This is where tartar used to be.',
      'Brush gently twice a day with a soft brush.',
      'Rinse with warm salt water if your gums feel sore.',
      'Clean between your teeth daily with floss or an interdental brush.',
      'Come back for a check-up and cleaning as advised, usually every 6 months.',
    ],
    call: CALL_GENERAL,
  },
  {
    key: 'crown', title: 'After a Crown or Bridge', emoji: '👑',
    intro: 'Your crown or bridge is in place.',
    points: [
      'If a temporary crown was placed, avoid sticky and hard food on that side.',
      'Floss by sliding the floss out sideways, not pulling it up, around a temporary crown.',
      'Mild sensitivity for a few days is normal.',
      'If your bite feels high, call us for a quick adjustment.',
      'Clean under a bridge daily with a floss threader or interdental brush.',
      'Avoid biting very hard things like ice, bones or hard nuts.',
    ],
    call: 'Call us if a temporary crown comes off, or if your bite feels wrong.',
  },
  {
    key: 'implant', title: 'After Implant Surgery', emoji: '🔩',
    intro: 'Your implant has been placed. Gentle care now helps it heal.',
    points: [
      'Bite on the gauze for 30 to 45 minutes if one was given.',
      'Use a cold pack on your cheek on the first day.',
      'Eat soft food and chew on the other side.',
      'Do not touch the area with your tongue or fingers.',
      'No smoking. Smoking slows healing and can affect the implant.',
      'From tomorrow, rinse gently with warm salt water after meals.',
      'Take only the medicines your dentist prescribed.',
      'Keep every review appointment.',
    ],
    call: CALL_SURGERY,
  },
  {
    key: 'denture', title: 'Caring for Your New Denture', emoji: '😁',
    intro: 'New dentures take a few weeks to get used to.',
    points: [
      'Start with soft food cut into small pieces, and chew on both sides.',
      'Speaking may feel strange at first. Reading aloud helps.',
      'Take your denture out at night to rest your gums, unless told otherwise.',
      'Clean your denture daily with a soft brush and water or denture cleaner.',
      'Keep it in water when it is out, so it does not dry and warp.',
      'Never use hot water on your denture.',
      'Sore spots are common at first. Do not adjust the denture yourself.',
    ],
    call: 'Call us if a sore spot does not go away, or the denture feels loose or cracks.',
  },
  {
    key: 'braces', title: 'Living with Braces', emoji: '😬',
    intro: 'Your braces are on. Here is how to look after them.',
    points: [
      'Teeth may feel sore for 3 to 5 days after each adjustment. Soft food helps.',
      'Avoid hard and sticky food: toffee, chewing gum, hard nuts, corn on the cob.',
      'Cut fruit like apples into small pieces.',
      'Brush after every meal, around each bracket and along the gum line.',
      'Use orthodontic wax if a wire or bracket rubs your cheek.',
      'Wear elastics or aligners exactly as advised.',
      'Keep all adjustment appointments.',
    ],
    call: 'Call us if a bracket comes loose or a wire pokes and wax does not help.',
  },
  {
    key: 'whitening', title: 'After Teeth Whitening', emoji: '🤍',
    intro: 'Your teeth have been whitened.',
    points: [
      'For 48 hours, avoid tea, coffee, cola, red sauces, turmeric-heavy curries and tobacco.',
      'Some sensitivity for 1 to 2 days is common.',
      'Use a sensitivity toothpaste if advised.',
      'Results last longer if you cut down on staining food and drinks.',
      'Come in for regular cleaning to keep teeth bright.',
    ],
    call: CALL_GENERAL,
  },
  {
    key: 'child', title: 'After Your Child\'s Treatment', emoji: '🧒',
    intro: 'Your child did well today.',
    points: [
      'If the mouth was numbed, watch that your child does not bite their lip, cheek or tongue.',
      'Give soft food and wait until the numbness wears off before eating.',
      'After a fluoride application, avoid eating or drinking for 30 minutes.',
      'Brush your child\'s teeth twice a day with the right amount of toothpaste for their age.',
      'Cut down on sweets, biscuits and sweet drinks between meals.',
      'No bottle with milk or juice at bedtime.',
      'Bring your child for a check-up every 6 months.',
    ],
    call: CALL_GENERAL,
  },
  {
    key: 'gum', title: 'After Gum Treatment', emoji: '🌿',
    intro: 'Your gum treatment has been done.',
    points: [
      'Gums may be sore and bleed a little for a few days.',
      'Avoid spicy, very hot and hard food for a few days.',
      'If a pack was placed, do not try to remove it.',
      'Brush gently and avoid the treated area until advised.',
      'Rinse with warm salt water after meals from tomorrow.',
      'No smoking. Smoking slows gum healing.',
      'Keep your review appointment.',
    ],
    call: CALL_SURGERY,
  },
]

export function getLeaflet(key: string): Leaflet | null {
  return LEAFLETS.find(l => l.key === key) || null
}

/** Languages (6 Dec 2026). English is the reference; the rest were
 *  translated from it by Claude (AI) and should be checked by a dentist who
 *  reads the language before sending. Each clinic can edit any language. */
export const LEAFLET_LANGS = [
  { code: 'en', label: 'English', native: 'English', script: 'latin' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', script: 'devanagari' },
  { code: 'mr', label: 'Marathi', native: 'मराठी', script: 'devanagari' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', script: 'kannada' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', script: 'telugu' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', script: 'tamil' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা', script: 'bengali' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', script: 'gurmukhi' },
] as const
export type LeafletLangCode = typeof LEAFLET_LANGS[number]['code']

const TRANSLATIONS: Record<Exclude<LeafletLangCode, 'en'>, LeafletLang> = { hi, mr, kn, te, ta, bn, pa }

export function isLeafletLang(code: string): code is LeafletLangCode {
  return LEAFLET_LANGS.some(l => l.code === code)
}

/** Row key in clinic_leaflets: 'extraction' for English, 'extraction:hi' otherwise. */
export function savedKey(key: string, lang: LeafletLangCode): string {
  return lang === 'en' ? key : `${key}:${lang}`
}

export function contactLabel(lang: LeafletLangCode): string {
  return lang === 'en' ? 'Call or WhatsApp' : TRANSLATIONS[lang].labels.contact
}

export const LEAFLET_TITLE_MAX = 60
export const LEAFLET_LINE_MAX = 180
export const LEAFLET_LINES_MAX = 12

/** A clinic's version: their saved edits, else the standard sheet. */
export interface LeafletText { title: string; intro: string; points: string[]; call: string; edited: boolean }

export function leafletText(key: string, lang: LeafletLangCode = 'en', saved?: { title?: string | null; intro?: string | null; points?: string[] | null; call?: string | null } | null): LeafletText | null {
  const en = getLeaflet(key)
  if (!en) return null
  const base = lang === 'en' ? en : TRANSLATIONS[lang].sheets[key] || en
  if (!saved) return { title: base.title, intro: base.intro, points: base.points, call: base.call, edited: false }
  return {
    title: saved.title || base.title,
    intro: saved.intro ?? base.intro,
    points: saved.points && saved.points.length ? saved.points : base.points,
    call: saved.call ?? base.call,
    edited: true,
  }
}

/** Plain text for a WhatsApp message. */
export function leafletMessage(t: LeafletText, clinic: { name: string; phone: string | null }, lang: LeafletLangCode = 'en'): string {
  return [
    `*${t.title}*`,
    t.intro,
    '',
    ...t.points.map(p => `• ${p}`),
    '',
    t.call,
    '',
    `${clinic.name}${clinic.phone ? ` · ${contactLabel(lang)}: ${clinic.phone}` : ''}`,
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
}
