// Why a dentist cannot recommend yet, in plain words, with the next step
// (3 Dec 2026). Shared by the Recommend button, /products/new and the API,
// so keep it free of server imports.

export type RecommendAccess = 'yes' | 'signin' | 'no_number' | 'pending' | 'rejected'

export interface RecommendGate {
  access: RecommendAccess
  /** Our team's note when we could not confirm the number. */
  note?: string
  regNumber?: string
}

export interface BlockReason { title: string; body: string; cta: string; href: string }

export function blockReason(g: RecommendGate): BlockReason | null {
  if (g.access === 'no_number') return {
    title: 'Add your registration number first',
    body: 'Only dentists whose State Dental Council registration we have checked can recommend. This keeps every recommendation from a real dentist. Add your number and state; we usually check it within a day.',
    cta: 'Add my registration number', href: '/verify',
  }
  if (g.access === 'pending') return {
    title: 'Your registration is being checked',
    body: `We are checking ${g.regNumber ? `number ${g.regNumber}` : 'your number'} on the State Dental Council register. This usually takes a day. You can recommend as soon as it is done.`,
    cta: 'See my status', href: '/verify',
  }
  if (g.access === 'rejected') return {
    title: 'We could not confirm your registration',
    body: g.note || 'We could not find your number on the State Dental Council register. Please check the number and your state.',
    cta: 'Fix my registration number', href: '/verify',
  }
  return null
}
