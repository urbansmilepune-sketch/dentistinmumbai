import Link from 'next/link'
import { initialsOf } from '@/lib/national'
import type { JobView } from '@/lib/jobs'

// One job in the /jobs list (dentist jobs board, 4 Dec 2026).
export const PAY_GREEN = '#166534'

export function ClinicMark({ name, photo, size = 44 }: { name: string; photo: string | null; size?: number }) {
  return (
    <div aria-hidden style={{ width: size, height: size, borderRadius: 12, background: '#1877F2', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: size * 0.32, flex: 'none', overflow: 'hidden' }}>
      {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initialsOf(name)}
    </div>
  )
}

export default function JobCard({ job, isNew }: { job: JobView; isNew?: boolean }) {
  return (
    <Link href={job.href} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 6, textDecoration: 'none', color: '#0F1923' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <ClinicMark name={job.clinicName} photo={job.poster.photo} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16 }}>{job.title}</div>
          <div style={{ fontSize: 13, color: '#475569' }}>
            {job.clinicName}{job.poster.verified && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, background: '#D9EDFB', color: '#1877F2', borderRadius: 6, padding: '1px 6px' }}>Verified</span>} · {job.place}
          </div>
        </div>
        {isNew && <span style={{ fontSize: 11, fontWeight: 700, background: '#D9EDFB', color: '#1877F2', borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>New</span>}
      </div>
      <div style={{ fontWeight: 800, color: PAY_GREEN, fontSize: 14 }}>{job.payLine}</div>
      <div style={{ fontSize: 13, color: '#334155', display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
        <span>🕘 {job.jobTypeLabel} · {job.timeLine}</span>
        {job.experienceLabel && <span>🎓 {job.experienceLabel}{job.specialty !== 'general' ? ` · ${job.specialtyLabel}` : ''}</span>}
      </div>
      <div style={{ fontSize: 12, color: '#94A3B8' }}>{job.postedAgo}{job.applicants ? ` · ${job.applicants} applied` : ''}</div>
    </Link>
  )
}
