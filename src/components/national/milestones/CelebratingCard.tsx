import Link from 'next/link'
import Avatar from '../home/Avatar'
import CongratsButton from './CongratsButton'
import ProofMark from './ProofMark'
import type { Celebration } from '@/lib/milestones'

// "Colleagues Celebrating" on the dentist's home (Milestones part 1,
// 6 Dec 2026): milestones shared this week by people I follow or dentists in
// my city, and today's birthdays of people I follow.

export default function CelebratingCard({ items }: { items: Celebration[] }) {
  if (!items.length) return null
  return (
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923' }}>Colleagues Celebrating</h2>
      {items.map(c => {
        const birthday = c.kind === 'birthday'
        return (
          <div key={`${c.dentist.id}-${c.milestoneId || 'bd'}`} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link href={`/professional/${c.dentist.slug}`} aria-label={c.dentist.name} style={{ display: 'inline-flex' }}>
              <Avatar name={c.dentist.name} photo={c.dentist.photo} size={40} />
            </Link>
            <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.4, color: '#0F1923' }}>
              <Link href={`/professional/${c.dentist.slug}`} style={{ fontWeight: 700, color: '#0F1923', textDecoration: 'none' }}>{c.dentist.name}</Link>
              {birthday ? ' has a birthday today' : <>: {c.title}{c.kind === 'number' && <ProofMark proof={c.proof} />}</>}
              {c.congrats > 0 && <span style={{ display: 'block', fontSize: 12, color: '#64748B' }}>{c.congrats} {birthday ? 'wished' : 'congratulated'}</span>}
            </div>
            <CongratsButton milestoneId={c.milestoneId} birthdayOf={birthday ? c.dentist.id : undefined} initialDone={c.iCongratulated} birthday={birthday} />
          </div>
        )
      })}
    </section>
  )
}
