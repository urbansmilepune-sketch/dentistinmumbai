'use client'

// Hero buttons for /pcmc. They ask the dentist list below (PcmcDentistList)
// to sort by distance or show only open clinics, via window events, so the
// hero itself can stay server-rendered.

import { NAVY, TEAL } from '@/app/dentist/[slug]/profileTheme'
import { NEAR_ME_EVENT, OPEN_NOW_EVENT } from './PcmcDentistList'

export default function PcmcHeroButtons({ openCount }: { openCount: number }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, maxWidth: 560 }}>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(NEAR_ME_EVENT))}
        style={{ flex: '1 1 240px', height: 50, border: 0, borderRadius: 12, background: TEAL, color: '#fff', fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
        Find Dentists Near Me
      </button>
      {openCount > 0 && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_NOW_EVENT))}
          style={{ flex: '1 1 200px', height: 50, borderRadius: 12, background: '#fff', border: `1.5px solid ${TEAL}`, color: NAVY, fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
        >
          See {openCount} Open Right Now
        </button>
      )}
    </div>
  )
}
