/* eslint-disable @typescript-eslint/no-explicit-any -- dentist rows are untyped */
// "Earned on DentistIn" badges on a dentist's profile. Shared by the website
// profile (/professional/<slug>) and the app's profile screen (7 Dec 2026).
import { getSpecialty } from '@/lib/dentalSpecialties'
import { isFoundingDentist } from '@/lib/national'
import { mentorBadge } from '@/lib/mentors'
import { isSenior } from '@/lib/seniors'
import { weekBestCount } from '@/lib/contests'

export interface ProfileBadge { label: string; sub: string; bg: string; color: string }

export async function profileBadges(d: any, topSpecialties: Array<{ slug: string; count: number }>, student: boolean, helpfulCount: number): Promise<ProfileBadge[]> {
  const badges: ProfileBadge[] = []
  if (isFoundingDentist(d.created_at)) badges.push({ label: 'Founding Dentist', sub: 'Among the first dentists on DentistIn', bg: '#FEF3C7', color: '#78350F' })
  if (d.is_verified) badges.push({ label: 'Registration Verified', sub: 'Dental Council number checked', bg: '#ECFDF5', color: '#065F46' })
  for (const s of topSpecialties) {
    if (s.count >= 5) {
      const label = getSpecialty(s.slug)?.label
      if (label) badges.push({ label: `Active ${label.toLowerCase()} contributor`, sub: `${s.count} cases shared`, bg: '#EFF6FF', color: '#1E3A8A' })
    }
  }
  // A senior to ask (6 Dec 2026): open mentors get a Mentor title.
  const mentor = student ? { mentor: false, mentees: 0 } : await mentorBadge(d.id).catch(() => ({ mentor: false, mentees: 0 }))
  if (mentor.mentor) badges.push({ label: 'Mentor', sub: mentor.mentees ? `Mentoring ${mentor.mentees} young dentist${mentor.mentees === 1 ? '' : 's'}` : 'Helps students and young dentists', bg: '#EFF6FF', color: '#1D4ED8' })
  // Seniors (6 Dec 2026, round 2): invited by the team to share a case a month.
  if (!student && await isSenior(d.id).catch(() => false)) badges.unshift({ label: 'DentistIn Senior', sub: 'Shares a case with the community every month', bg: '#FFF7ED', color: '#9A3412' })
  // Weekly challenge (9 Dec 2026): Week's Best, with how many weeks won.
  const weeks = await weekBestCount(d.id).catch(() => 0)
  if (weeks > 0) badges.unshift({ label: weeks > 1 ? `Week's Best ×${weeks}` : "Week's Best", sub: `Won the dentistIN weekly challenge ${weeks === 1 ? 'once' : `${weeks} times`}`, bg: '#FDF0E6', color: '#0F172A' })
  if (helpfulCount >= 10) badges.push({ label: 'Trusted by Peers', sub: `${helpfulCount} answers marked helpful`, bg: '#F5F3FF', color: '#5B21B6' })
  return badges
}
